<h1 align="center">
  <img src="static/mark.svg" width="36" height="36" alt=""> Link Graph 2.0 Desktop
</h1>

<p align="center">
  Локальний редактор графів для OSINT та роботи з джерелами
</p>

<p align="center">
  <a href="https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml"><img src="https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml/badge.svg?branch=desktop-v2" alt="Тести"></a>
  <a href="https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml"><img src="https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml/badge.svg?branch=desktop-v2" alt="Збірка для Windows"></a>
</p>

<p align="center">
  <strong><a href="https://github.com/Liubomyr2006/Link-Graph/releases/tag/v2.0.0">Завантажити для Windows</a></strong> ·
  <a href="#запуск-з-коду">Запуск з коду</a> ·
  <a href="docs/API.md">API</a> ·
  <a href="README.en.md">English</a>
</p>

У **Link Graph** можна простежити, як пов’язані профілі, домени й документи. Додайте їх на схему, прикріпіть джерела й позначте зв’язки, які ще треба перевірити. Справи, вкладення та історія змін зберігаються на вашому комп’ютері. З власними матеріалами можна працювати офлайн без облікового запису.

![Демонстраційна справа Aurora з сімома вузлами, дев’ятьма зв’язками й відкритою панеллю аналізу](docs/images/aurora-uk.png)

## Встановлення на Windows

Для **Windows 10 або 11 (x64)** потрібен [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Python уже входить до обох збірок.

| Версія 2.0.0 | Як запустити |
| --- | --- |
| [Інсталятор (.exe)](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/LinkGraph-2.0.0-Setup-x64.exe) | Запустіть файл і дотримуйтеся вказівок інсталятора. Програма з’явиться в меню «Пуск» поточного користувача. |
| [Portable (.zip)](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/LinkGraph-2.0.0-Portable-x64.zip) | Розпакуйте весь архів і відкрийте `LinkGraph\LinkGraph.exe`. Залиште папку `_internal` поруч із програмою. |

> [!IMPORTANT]
> Обидві збірки v2.0.0 **без цифрового підпису**. Перед запуском звірте SHA-256 із [SHA256SUMS.txt](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/SHA256SUMS.txt). Контрольна сума підтверджує збіг файлу з опублікованою збіркою, але не засвідчує особу видавця.

<details>
<summary>Як перевірити файл і що робити, якщо вікно не відкривається</summary>

Відкрийте PowerShell у папці завантажень і виконайте команду для свого файлу.

```powershell
Get-FileHash .\LinkGraph-2.0.0-Setup-x64.exe -Algorithm SHA256
Get-FileHash .\LinkGraph-2.0.0-Portable-x64.zip -Algorithm SHA256
```

Порівняйте значення `Hash` із рядком для відповідного файлу. Якщо суми різні, не запускайте файл. Завантажте його повторно зі [сторінки релізу](https://github.com/Liubomyr2006/Link-Graph/releases/tag/v2.0.0).

Якщо вікно не відкривається, перевірте наявність WebView2 і перегляньте `%LOCALAPPDATA%\LinkGraph\startup.log`.

</details>

## Демосправа Aurora

Мову інтерфейсу можна змінити вгорі праворуч. Доступні українська, англійська, німецька, французька, російська й китайська.

На головному екрані натисніть **Відкрити приклад**. Програма створить окрему справу `Aurora / 01` з вигаданими даними. Відкрийте **Аналіз графа** праворуч і спробуйте два запити.

| Виберіть вузли | Натисніть | Результат |
| --- | --- | --- |
| `Notes` і `Index` | **Найкоротший шлях** | Notes → Studio → Mira → Index |
| `Mira` й `aurora.example` | **Спільні сусіди** | Aurora та Index |

Аналіз ігнорує напрямок стрілок. Шлях показує, через які вузли можна дістатися від одного об’єкта до іншого. Щоб зрозуміти зміст зв’язку, виберіть лінію й перегляньте її властивості.

## Робота зі справою

- **Побудова графа.** Створіть справу, додайте вузли й натисніть **З’єднати**. Виберіть два вузли й укажіть тип зв’язку, наприклад «Підтверджує», «Заперечує» або «Можливо».
- **Пошук.** Введіть нікнейм GitHub, публічну електронну адресу або домен у поле ліворуч. Результати доповнять поточний граф. Перевірте збіги за першоджерелами.
- **Джерела.** Для вузла можна записати посилання, нотатку, тег, статус і власну оцінку достовірності. Утримуйте `Shift`, щоб вибрати кілька вузлів, і натисніть **Додати доказ**, щоб прив’язати до них один файл.
- **Перевірка.** Для вкладень доступна перевірка SHA-256. Файли PNG, JPEG, GIF і PDF можна переглянути в програмі. Панель аналізу знаходить дублікати й групує пов’язані вузли. **Порівняти справи** зіставляє вузли за типом і нормалізованим підписом.
- **Висновки.** Натисніть олівець біля назви справи, запишіть висновки й виберіть **Експорт**. Збережені зміни можна переглянути в **Історії версій**.

<details>
<summary>Клавіші та автозбереження</summary>

| Клавіші | Дія |
| --- | --- |
| `Ctrl+S` | Зберегти справу |
| `Ctrl+Z` / `Ctrl+Y` | Скасувати / повторити зміну |
| `F` / `+` / `-` | Вмістити граф у вікно / збільшити / зменшити |
| `Delete` або `Backspace` | Видалити вибрані елементи |
| `Esc` | Вийти з режиму зв’язування, прибрати підсвічування й виділення |

Автозбереження спрацьовує через 1,25 с після останньої зміни. Перехід до іншої справи, експорт і додавання файлів зберігають зміни навіть за вимкненого автозбереження. Якщо виник конфлікт версій, завантажте запропонований JSON із локальними змінами до перезавантаження вікна.

</details>

## Експорт і резервні копії

| Що потрібно | Що вибрати |
| --- | --- |
| Передати одну справу разом із файлами | **ZIP** містить поточний граф, коментарі, перелік змін, активні вкладення й контрольні суми. |
| Перенести граф без вмісту файлів | **JSON** зберігає координати, зв’язки, нотатки, коментарі та висновки. |
| Підготувати звіт | **PDF**, **DOCX** або **HTML** містять схему й таблиці. Назви полів у звітах англійською. |
| Використати дані в іншій програмі | **CSV** для таблиць, **GraphML** для редакторів графів, **PNG** для зображення. |
| Зберегти всі справи та повну історію | **Резервна копія бази** на головному екрані. |

Імпорт JSON або ZIP версії 2.0 створює **нову справу** з власною історією. Розмір одного вкладення або JSON обмежено 25 МіБ. Розпакований ZIP може займати до 256 МіБ. Одна справа підтримує до 10 000 вузлів і 30 000 зв’язків.

<details>
<summary>Де лежить база та як відновити дані</summary>

Встановлена програма й Portable за замовчуванням відкривають одну базу. Якщо скопіювати лише папку Portable, справи залишаться на попередньому комп’ютері.

| Система | Файл бази |
| --- | --- |
| Windows | `%LOCALAPPDATA%\LinkGraph\linkgraph-v2.sqlite3` |
| Linux і macOS | `~/.local/share/LinkGraph/linkgraph-v2.sqlite3` |

Змінна середовища `LINK_GRAPH_HOME` задає інший каталог даних. Якщо в базі є справи, під час першого запуску за добу програма створює копію в підпапці `backups`. Зберігаються сім останніх щоденних копій і всі ручні. Видалення справи не змінює старі копії.

- **Одна справа.** У панелі **Історія версій** натисніть **Відновити** біля потрібного запису. Програма створить нову версію та збереже попередні.
- **Уся база.** Закрийте всі запущені копії Link Graph. Перемістіть поточну базу в безпечне місце й скопіюйте потрібну резервну копію до каталогу даних під назвою `linkgraph-v2.sqlite3`.

</details>

## Як перенести дані з 1.0

Закрийте стару версію й зробіть копію всієї папки з `cases`, `evidence`, `project.json` і `link_graph.db`. Відкрийте PowerShell у папці з новим `LinkGraph.exe` та вкажіть шлях до копії.

```powershell
.\LinkGraph.exe --migrate "C:\Projects\Link-Graph-v1"
```

Імпортер переносить справи, коментарі й файли, на які посилаються вузли. `project.json` стає окремою справою. Повторний запуск із тим самим шляхом пропускає вже перенесені справи. Перевірте `%LOCALAPPDATA%\LinkGraph\migration.log` і перегляньте вкладення. У версії 1.0 файли різних справ могли змішуватися або перезаписуватися.

## Дані й мережа

Графи та вкладення зберігаються в SQLite. База й резервні копії не мають вбудованого шифрування. Перед передаванням архіву перевірте його вміст, зокрема коментарі та файли.

Пошук за нікнеймом або електронною адресою надсилає запит до GitHub. Для доменів програма використовує DNS, а для отримання метаданих сторінки звертається до вибраного сайту. Змінна `GITHUB_TOKEN` необов’язкова. Докладніше в [політиці конфіденційності](PRIVACY.md).

## Запуск з коду

Граф відображає Cytoscape.js, а локальний API працює на FastAPI. У Windows програма відкриває інтерфейс через pywebview і WebView2. Браузерну версію протестовано з Python 3.12, 3.13 і 3.14.

```bash
git clone https://github.com/Liubomyr2006/Link-Graph.git
cd Link-Graph
```

**Windows.** З Python 3.12 x64 запустіть `Start.cmd` для окремого вікна або `.\start.ps1 -Browser` для браузера. Скрипт створить віртуальне середовище й встановить залежності.

**Linux і macOS.** У терміналі виконайте команди з кореня репозиторію.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

У браузерному режимі відкрийте [127.0.0.1:8000](http://127.0.0.1:8000). Сервер розрахований на одного користувача й не має автентифікації. Не відкривайте порт у зовнішню мережу.

<details>
<summary>Тести, міграція з коду та збірка для Windows</summary>

В активованому середовищі зі встановленими залежностями виконайте команди нижче. Для тестів аналізу графа потрібен Node.js.

```bash
python -m pip install playwright
python -m playwright install chromium
python -m pytest -q
node --test tests/analysis.test.mjs
```

Для міграції використайте `python -m backend.legacy /path/to/old/workspace` або `.\start.ps1 -Migrate "C:\Projects\Link-Graph-v1"` на Windows.

Для збірки потрібні Python 3.12 x64, WebView2 та Inno Setup 6. Команда `.\build.ps1` запускає тести, перевіряє відкриття прикладу в зібраній програмі й записує інсталятор, Portable та SHA-256 у `dist`.

</details>

## Code signing policy

**The Windows installer and portable package for v2.0.0 are unsigned.** Link Graph has applied to the SignPath Foundation program. If approved, signed releases will carry the following credit.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

[Liubomyr2006](https://github.com/Liubomyr2006) is the author, reviewer of external changes and signing approver. Signing requires MFA on GitHub and SignPath, review of external contributions and manual approval of each signing request. The [signing workflow](docs/SIGNING.md) submits only the Windows installer built on GitHub Actions. It verifies the returned publisher, timestamp, product name and version.

---

[Архітектура](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Зміни](CHANGELOG.md) · [Участь у розробці](CONTRIBUTING.md) · [Безпека](SECURITY.md) · [Ліцензія MIT](LICENSE)
