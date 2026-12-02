# Contributing

## Local setup

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m pytest -q
uvicorn app:app --reload
```

## Before submitting

1. Keep runtime data outside source control.
2. Do not commit `.env`, tokens, `evidence/`, `cases/`, `link_graph.db` or `project.json`.
3. Add focused tests for new behavior.
4. Run `python -m pytest -q`.
5. Check JavaScript syntax with `node --check static/app.js` and `node --check static/i18n.js`.
6. Document public API changes in `docs/API.md`.

## Pull requests

- Explain the problem and result.
- Include screenshots for UI changes.
- Keep changes focused.
- Include test commands and outcomes.
- Do not include personal or private investigation data.
