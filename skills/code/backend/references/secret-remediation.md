# If `scan.js` Finds a Real Secret

Finding a hardcoded secret in source is not the end of the fix — rotating it is the actual fix; removing it from the file alone leaves the leaked value valid forever if it was ever committed to version control or deployed.

## Immediate steps, in order

1. **Rotate the credential at its source first** (the cloud provider console, the API dashboard) — a secret that's been in a git repo, even briefly, or in a deployed build, must be treated as already compromised. Removing it from the current file does not invalidate it.
2. **Move it to an environment variable** or a secrets manager, never back into a committed file:
   - Node: `process.env.API_KEY`, loaded via a `.env` file that is in `.gitignore`.
   - PHP: `getenv('API_KEY')` or a framework's own env-loading convention.
   - Python: `os.environ['API_KEY']`.
3. **Add the leaked file's pattern to `.gitignore`** if it's a config/env file that shouldn't have been committed in the first place.
4. **If it was committed to git history**, removing it from the current file is not enough — the old commit still has it. Use `git filter-repo` (or BFG Repo-Cleaner) to purge it from history, then force-push — coordinate with anyone else using the repo before doing this, since it rewrites shared history.

## Writing new code so this doesn't recur

```js
// Wrong — the exact pattern this tool flags:
const apiKey = "sk_live_abc123realkeyvalue";

// Correct:
const apiKey = process.env.STRIPE_SECRET_KEY;
if (!apiKey) throw new Error('STRIPE_SECRET_KEY is not set');
```

```php
// Wrong:
$dbPassword = "actualPasswordHere123";

// Correct:
$dbPassword = getenv('DB_PASSWORD') ?: throw new RuntimeException('DB_PASSWORD not set');
```

A `.env.example` file with placeholder values (`API_KEY=your_key_here`) committed alongside the real `.env` (gitignored) documents what's needed without exposing anything — `scan.js`'s exclusion list already recognizes common placeholder patterns so a well-written `.env.example` won't false-positive.
