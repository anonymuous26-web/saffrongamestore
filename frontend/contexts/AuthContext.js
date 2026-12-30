
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { auth, db } from "@/firebase";
import { apiUrl } from "@/lib/api";
import { AVATAR_MAP } from "@/lib/avatars";
import AuthModal from "@/components/AuthModal";

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from "firebase/auth";

import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";

const AuthContext = createContext(undefined);

const clientRateBuckets = new Map();

function enforceClientRateLimit(key, maxAttempts, windowMs, label) {
  const now = Date.now();
  let timestamps = clientRateBuckets.get(key) || [];
  try {
    const raw = window.sessionStorage.getItem(`saffron_rl_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) timestamps = parsed;
    }
  } catch {}

  timestamps = timestamps.filter((t) => now - t < windowMs);
  if (timestamps.length >= maxAttempts) {
    const waitSec = Math.max(
      1,
      Math.ceil((windowMs - (now - timestamps[0])) / 1000)
    );
    throw new Error(`Too many ${label} attempts. Please wait ${waitSec}s and try again.`);
  }

  timestamps.push(now);
  clientRateBuckets.set(key, timestamps);
  try {
    window.sessionStorage.setItem(`saffron_rl_${key}`, JSON.stringify(timestamps));
  } catch {}
}

function getActionCodeSettings() {
  if (typeof window === "undefined") return undefined;
  return {
    url: `${window.location.origin}/profile`,
    handleCodeInApp: false,
  };
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error(
      "useAuth() must be used inside AuthProvider. Check app/layout.js."
    );
  }

  return context;
}

export function AuthProvider({ children }) {
  // Marketplace profile: plain application data for the UI.
  const [currentUser, setCurrentUser] = useState(null);

  // Actual Firebase Auth User. Use this object to obtain ID tokens.
  const [firebaseUser, setFirebaseUser] = useState(null);

  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState("signin");

  const openAuthModal = useCallback((mode = "signin") => {
    setAuthError(null);
    setAuthModalMode(mode === "signup" ? "signup" : "signin");
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  // Prevent stale profile-loading requests from overwriting newer auth state.
  const authGeneration = useRef(0);

  useEffect(() => {
    let active = true;

    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          result.user
            .getIdToken()
            .then((idToken) =>
              fetch(apiUrl("/api/auth/session"), {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ idToken }),
              })
            )
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (active && err?.code !== "auth/popup-closed-by-user") {
          setAuthError(err?.message || "Google sign-in redirect failed.");
        }
      });

    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        const generation = ++authGeneration.current;

        if (!active) return;

        setAuthError(null);
        setFirebaseUser(user ?? null);

        if (!user) {
          setCurrentUser(null);
          setLoading(false);
          return;
        }

        // Immediately make basic account information available.
        // The Firebase User itself stays in firebaseUser.
        setCurrentUser({
          uid: user.uid,
          email: user.email ?? "",
          displayName: user.displayName ?? "Player",
          photoURL: user.photoURL ?? "",
          wishlist: [],
          createdAt: null,
        });

        setLoading(true);

        try {
          const userRef = doc(db, "users", user.uid);
          const userSnapshot = await getDoc(userRef);

          if (
            !active ||
            generation !== authGeneration.current
          ) {
            return;
          }

          const profileData = userSnapshot.exists()
            ? userSnapshot.data()
            : {};

          const profile = {
            uid: user.uid,
            email: user.email ?? "",
            displayName:
              profileData.displayName ??
              user.displayName ??
              "Player",
            photoURL:
              profileData.photoURL ?? user.photoURL ?? "",
            avatarId:
              typeof profileData.avatarId === "string" &&
              AVATAR_MAP[profileData.avatarId]
                ? profileData.avatarId
                : "",
            wishlist: Array.isArray(profileData.wishlist)
              ? profileData.wishlist
              : [],
            createdAt: profileData.createdAt ?? null,
          };

          if (!userSnapshot.exists()) {
            await setDoc(userRef, {
              ...profile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            // Update basic profile fields without replacing the wishlist
            // or other unrelated profile data.
            await setDoc(
              userRef,
              {
                email: profile.email,
                displayName: profile.displayName,
                photoURL: profile.photoURL,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }

          if (
            active &&
            generation === authGeneration.current
          ) {
            setCurrentUser(profile);
          }
        } catch (error) {
          console.error("Failed to load user profile:", error);

          if (
            active &&
            generation === authGeneration.current
          ) {
            setAuthError(
              "You are signed in, but your profile could not be loaded. Check your connection and Firestore permissions."
            );

            // Keep the account usable for authentication-dependent
            // operations even if the Firestore profile is unavailable.
            setCurrentUser({
              uid: user.uid,
              email: user.email ?? "",
              displayName: user.displayName ?? "Player",
              photoURL: user.photoURL ?? "",
              wishlist: [],
              createdAt: null,
            });
          }
        } finally {
          if (
            active &&
            generation === authGeneration.current
          ) {
            setLoading(false);
          }
        }
      },
      (error) => {
        console.error(
          "Firebase authentication listener error:",
          error
        );

        if (active) {
          ++authGeneration.current;
          setAuthError(
            error.message || "Authentication failed."
          );
          setFirebaseUser(null);
          setCurrentUser(null);
          setLoading(false);
        }
      }
    );

    return () => {
      active = false;
      ++authGeneration.current;
      unsubscribe();
    };
  }, []);

  const formatAuthError = useCallback((error, fallback = "Authentication failed.") => {
    const code = error?.code || "";
    switch (code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Invalid email or password.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/email-already-in-use":
        return "An account with this email already exists. Try signing in instead.";
      case "auth/weak-password":
        return "Password must be at least 6 characters.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      case "auth/operation-not-allowed":
        return "Email/Password sign-in is not enabled yet in Firebase Console → Authentication → Sign-in method.";
      default:
        return error?.message || fallback;
    }
  }, []);

  const applyAuthenticatedUser = useCallback((user) => {
    if (!user) return;
    setFirebaseUser(user);
    setCurrentUser((prev) => ({
      uid: user.uid,
      email: user.email ?? prev?.email ?? "",
      displayName: user.displayName ?? prev?.displayName ?? "Player",
      photoURL: user.photoURL ?? prev?.photoURL ?? "",
      wishlist: Array.isArray(prev?.wishlist) ? prev.wishlist : [],
      createdAt: prev?.createdAt ?? null,
    }));

    // Establish HttpOnly Secure session cookie in the background.
    user
      .getIdToken()
      .then((idToken) =>
        fetch(apiUrl("/api/auth/session"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        })
      )
      .catch(() => {});
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({
      prompt: "select_account",
    });

    try {
      enforceClientRateLimit("login", 5, 60_000, "sign-in");
      const result = await signInWithPopup(auth, provider);

      if (result?.user) {
        applyAuthenticatedUser(result.user);
      }

      return result.user;
    } catch (error) {
      if (
        error?.code === "auth/popup-blocked" ||
        error?.code === "auth/operation-not-supported-in-this-environment"
      ) {
        await signInWithRedirect(auth, provider);
        return null;
      }

      if (error?.code === "auth/unauthorized-domain") {
        const host =
          typeof window !== "undefined" ? window.location.hostname : "this domain";
        const msg = `Domain "${host}" is not authorized in Firebase Auth. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
        setAuthError(msg);
        throw new Error(msg);
      }

      if (error.code !== "auth/popup-closed-by-user") {
        console.error("Google sign-in failed:", error);
        setAuthError(
          error.message || "Google sign-in failed."
        );
      }

      throw error;
    }
  }, [applyAuthenticatedUser]);

  const loginWithGoogleRedirect = useCallback(async () => {
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithRedirect(auth, provider);
  }, []);

  const loginWithEmail = useCallback(
    async (email, password) => {
      setAuthError(null);
      const cleanEmail = String(email || "").trim();
      if (!cleanEmail || !password) {
        const msg = "Please enter both email and password.";
        setAuthError(msg);
        throw new Error(msg);
      }

      try {
        enforceClientRateLimit("login", 5, 60_000, "sign-in");
        const result = await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
        if (result?.user) {
          applyAuthenticatedUser(result.user);
        }
        return result.user;
      } catch (error) {
        const msg = formatAuthError(error, "Email sign-in failed.");
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [applyAuthenticatedUser, formatAuthError]
  );

  const registerWithEmail = useCallback(
    async (email, password, displayName = "") => {
      setAuthError(null);
      const cleanEmail = String(email || "").trim();
      const cleanName = String(displayName || "").trim();
      if (!cleanEmail || !password) {
        const msg = "Please enter both email and password.";
        setAuthError(msg);
        throw new Error(msg);
      }

      try {
        enforceClientRateLimit("register", 3, 60_000, "account creation");
        const result = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
        if (result?.user) {
          if (cleanName) {
            await updateProfile(result.user, { displayName: cleanName }).catch(
              () => {}
            );
          }
          await sendEmailVerification(result.user, getActionCodeSettings()).catch(() => {});
          applyAuthenticatedUser(result.user);
        }
        return result.user;
      } catch (error) {
        const msg = formatAuthError(error, "Account creation failed.");
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [applyAuthenticatedUser, formatAuthError]
  );

  const sendPasswordReset = useCallback(
    async (email) => {
      setAuthError(null);
      const cleanEmail = String(email || "").trim();
      if (!cleanEmail) {
        const msg = "Enter your email address first.";
        setAuthError(msg);
        throw new Error(msg);
      }
      try {
        enforceClientRateLimit("reset_email", 1, 60_000, "password reset email");
        await sendPasswordResetEmail(auth, cleanEmail, getActionCodeSettings());
        return true;
      } catch (error) {
        const msg = formatAuthError(error, "Could not send password reset email.");
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [formatAuthError]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) {
      throw new Error("Please sign in first.");
    }
    enforceClientRateLimit("verify_email", 1, 60_000, "verification email");
    await sendEmailVerification(auth.currentUser, getActionCodeSettings());
    return true;
  }, []);

  const updateUserProfile = useCallback(
    async ({ displayName, avatarId } = {}) => {
      if (!firebaseUser || !currentUser) {
        throw new Error("Please sign in to update your profile.");
      }

      const nextName =
        typeof displayName === "string" && displayName.trim()
          ? displayName.trim().slice(0, 60)
          : currentUser.displayName || "Player";

      let nextAvatarId = currentUser.avatarId || "";
      if (avatarId !== undefined) {
        if (avatarId === "" || avatarId === null) {
          nextAvatarId = "";
        } else if (typeof avatarId === "string" && AVATAR_MAP[avatarId]) {
          nextAvatarId = avatarId;
        } else {
          throw new Error("Invalid avatar selection.");
        }
      }

      await updateProfile(firebaseUser, {
        displayName: nextName,
      }).catch(() => {});

      const userRef = doc(db, "users", firebaseUser.uid);
      await setDoc(
        userRef,
        {
          displayName: nextName,
          avatarId: nextAvatarId,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setCurrentUser((prev) =>
        prev
          ? {
              ...prev,
              displayName: nextName,
              avatarId: nextAvatarId,
            }
          : prev
      );

      return { displayName: nextName, avatarId: nextAvatarId };
    },
    [firebaseUser, currentUser]
  );

  const logout = useCallback(async () => {
    setAuthError(null);

    try {
      await fetch(apiUrl("/api/auth/logout"), {
        method: "POST",
        credentials: "include",
      }).catch(() => {});
      await signOut(auth);
      setFirebaseUser(null);
      setCurrentUser(null);
    } catch (error) {
      console.error("Sign-out failed:", error);
      setAuthError(error.message || "Could not sign out.");
      throw error;
    }
  }, []);

  const updateWishlist = useCallback(
    async (gameId) => {
      if (!firebaseUser || !currentUser) {
        throw new Error(
          "Please sign in to manage your wishlist."
        );
      }

      if (
        typeof gameId !== "string" ||
        gameId.trim().length === 0
      ) {
        throw new Error("A valid game ID is required.");
      }

      const userRef = doc(db, "users", firebaseUser.uid);

      try {
        const updatedWishlist = await runTransaction(
          db,
          async (transaction) => {
            const userSnapshot = await transaction.get(userRef);

            if (!userSnapshot.exists()) {
              throw new Error(
                "Your user profile could not be found."
              );
            }

            const userData = userSnapshot.data();
            const existingWishlist = Array.isArray(
              userData.wishlist
            )
              ? userData.wishlist
              : [];

            const nextWishlist = existingWishlist.includes(gameId)
              ? existingWishlist.filter((id) => id !== gameId)
              : [...existingWishlist, gameId];

            transaction.update(userRef, {
              wishlist: nextWishlist,
              updatedAt: serverTimestamp(),
            });

            return nextWishlist;
          }
        );

        setCurrentUser((previousUser) => {
          if (!previousUser) return previousUser;

          return {
            ...previousUser,
            wishlist: updatedWishlist,
          };
        });

        return updatedWishlist;
      } catch (error) {
        console.error("Wishlist update failed:", error);
        throw error;
      }
    },
    [firebaseUser, currentUser]
  );

  // Central helper for requests that need a Firebase ID token.
  const getIdToken = useCallback(
    async (forceRefresh = false) => {
      if (!firebaseUser) {
        throw new Error(
          "Please sign in before continuing."
        );
      }

      return firebaseUser.getIdToken(forceRefresh);
    },
    [firebaseUser]
  );

  const value = useMemo(
    () => ({
      currentUser,
      firebaseUser,
      loading,
      authError,
      isAuthModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      loginWithGoogle,
      loginWithGoogleRedirect,
      loginWithEmail,
      registerWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      updateUserProfile,
      logout,
      updateWishlist,
      getIdToken,
    }),
    [
      currentUser,
      firebaseUser,
      loading,
      authError,
      isAuthModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      loginWithGoogle,
      loginWithGoogleRedirect,
      loginWithEmail,
      registerWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      updateUserProfile,
      logout,
      updateWishlist,
      getIdToken,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthModal />
    </AuthContext.Provider>
  );
}
