# Link Graph

**Link Graph** - локальна OSINT/розслідувальна робоча станція для побудови інтерактивних графів зв'язків у браузері.

Проєкт поєднує FastAPI-бекенд, SQLite та Cytoscape.js. Він працює локально, зберігає справи окремо і не потребує хмарної авторизації.

> Використовуйте проєкт лише з даними, які належать вам або дозволено досліджувати. Додаток призначений для легальної перевірки публічних джерел та осмисленої роботи з доказами.

![Platform](https://img.shields.io/badge/platform-Windows-2563eb)
![Python](https://img.shields.io/badge/python-3.14+-3776ab)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688)
![License](https://img.shields.io/badge/license-MIT-success)

## Можливості

- Інтерактивний граф із переміщенням, масштабуванням, layout-кнопками та пошуком вузлів.
- Збережені справи в окремих вкладках без змішування графів.
- Ручне створення вузлів: нік, email, домен, профіль, посилання, файл, папка або загальний вузол.
- Автоматичний пошук для GitHub користувачів, репозиторіїв і публічного email.
- DNS-перевірка доменів: A, AAAA, CNAME, MX, NS та TXT.
- Створення стрілок перетягуванням із типами: зв'язано, підтверджує, заперечує, можливо, належить.
- Кольорові й пунктирні зв'язки, двонапрямлені стрілки, підписи і редагування в inspector-панелі.
- Завантаження файлів, папок і посилань-доказів у локальне сховище.
- Нотатки, теги, статуси, коментарі та таймлайн вузлів.
- Автозбереження, ручне збереження, JSON-імпорт та експорт графа.
- Експорт у PNG, JSON, HTML-звіт, PDF-звіт і ZIP справи.
- SQLite-база для справ і коментарів.
- Темна та світла тема.
- Українська, англійська, російська, німецька, французька та китайська локалізації.
- Контекстне меню для вузлів, порожньої області та стрілок.

## Стек

| Шар | Технологія |
|---|---|
| Backend | Python, FastAPI, Pydantic |
| Database | SQLite |
| HTTP client | HTTPX |
| DNS | dnspython |
| Graph UI | Cytoscape.js |
| PDF | ReportLab |
| Tests | Pytest |

## Вимоги

- Windows 10/11 або Linux/macOS.
- Python 3.12+.
- Підключення до мережі для публічних GitHub/DNS запитів.
- Браузер Chrome, Edge або Firefox.

На Windows для Python 3.14 рекомендовано залишати точну версію з офіційного встановлювача або `py`.

## Швидкий запуск Windows

```powershell
git clone https://github.com/Liubomyr2006/Link-Graph.git
cd Link-Graph
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app:app --reload
```

Відкрити `http://127.0.0.1:8000`.

Альтернативний запуск через скрипт:

```powershell
.\start.ps1
```

## Запуск Linux/macOS

```bash
git clone https://github.com/Liubomyr2006/Link-Graph.git
cd Link-Graph
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --reload
```

## GitHub API token

Токен необов'язковий. Без нього працюють публічні запити з обмеженнями GitHub.

PowerShell:

```powershell
$env:GITHUB_TOKEN = "github_pat_..."
uvicorn app:app --reload
```

Linux/macOS:

```bash
export GITHUB_TOKEN="github_pat_..."
uvicorn app:app --reload
```

Не додавайте справжній токен у Git або `.env`.

## Структура проєкту

```text
app.py              FastAPI application and API routes
database.py         SQLite initialization and connection
requirements.txt    Python dependencies
static/
  index.html        Application shell
  app.js            Graph, UI and interactions
  i18n.js           Interface translations
  styles.css        Themes and layout
  cytoscape.min.js  Bundled Cytoscape.js library
tests/
  test_app.py       API and behavior tests
docs/
  API.md            API reference
  ARCHITECTURE.md   Components and data flow
```

## Основна робота

1. Введіть нікнейм, email або домен у пошуковий рядок.
2. Натисніть **Пошук** або `Enter`.
3. Клікніть вузол для перегляду і розширення.
4. Натисніть **З'єднати вузли**, виберіть джерело та ціль.
5. Уведіть тип і підпис стрілки в правій inspector-панелі.
6. Додайте фото, файл, папку або посилання-доказ.
7. Створіть названу справу й увімкніть автозбереження.

## Клавіатура

| Клавіша | Дія |
|---|---|
| `F` | Fit графа |
| `+` / `-` | Масштаб |
| `Delete` / `Backspace` | Видалити вибраний вузол або стрілку |
| `Ctrl+Z` | Скасувати зміну |
| `Ctrl+Y` | Повторити зміну |
| `Escape` | Закрити меню або inspector |

## Зберігання даних

- `link_graph.db` - SQLite база справ і коментарів.
- `cases/*.json` - окремі JSON-файли справ.
- `project.json` - поточний стан проєкту.
- `evidence/` - завантажені доказові файли.
- `evidence/index.json` - індекс доказових вузлів.

Усі перелічені файли ігноруються Git `.gitignore` і не призначені для публікації разом із вихідним кодом.

## Тестування

```powershell
python -m pip install pytest
python -m pytest -q
```

Перевіряється класифікація пошуку, API-графи, докази, справи, коментарі, імпорт, ZIP та PDF-звіти.

## API

Документація FastAPI доступна локально:

- Swagger UI: `http://127.0.0.1:8000/docs`
- OpenAPI: `http://127.0.0.1:8000/openapi.json`

Детальний довідник: [docs/API.md](docs/API.md).

## Безпека

- Не завантажуйте приватні ключі або секретні токени в папку проєкту.
- Не публікуйте папки `evidence/`, `cases/`, `project.json` і `link_graph.db`.
- Довіряйте лише посиланням і файлами, які ви свідомо зберегли.
- Додаток не авторизований для прихованого збору або brute-force пошуку.
- Публічні API можуть змінювати ліміти і формат відповіді.

## Ліцензія

MIT. Дивіться [LICENSE](LICENSE).

## Автор

Проєкт створено для локальної роботи з зв'язками та доказами.
