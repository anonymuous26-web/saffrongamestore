param(
  [switch]$Push
)

Write-Host "Checking git status..."
git status -s

Write-Host "Reverting latest commit (HEAD) cleanly..."
git revert --no-edit HEAD
if ($LASTEXITCODE -ne 0) {
  Write-Error "Auto-rollback revert failed. Resolve conflicts manually."
  exit 1
}

if ($Push) {
  Write-Host "Pushing rollback commit to origin/main..."
  git push origin main
} else {
  Write-Host "Rollback commit created locally. Run 'git push origin main' to deploy rollback."
}
