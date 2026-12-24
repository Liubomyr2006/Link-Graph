# <img src="static/mark.svg" width="32" height="32" alt=""> Link Graph 2.0 Desktop

[English](README.en.md) · [Реліз v2.0.0](https://github.com/Liubomyr2006/Link-Graph/releases/tag/v2.0.0) · [Запуск з коду](#запуск-з-коду)

У Link Graph можна зібрати матеріали розслідування на одній схемі. З’єднайте профіль із репозиторієм або прикріпіть до домену документ, у якому він згадується. Якщо зв’язок поки що під питанням, виберіть «Можливо». На графі з’явиться пунктирна лінія.

У кожної справи окремий граф, вкладення й історія змін. Усе зберігається локально в SQLite. Можна працювати офлайн без реєстрації.

![Справа Aurora у Link Graph. Праворуч від графа відкрито панель аналізу](docs/images/aurora-uk.png)

## Windows 10 і 11 (x64)

[Інсталятор](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/LinkGraph-2.0.0-Setup-x64.exe) додає Link Graph у меню «Пуск». Якщо завантажили [Portable](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/LinkGraph-2.0.0-Portable-x64.zip), розпакуйте весь архів і запустіть `LinkGraph\LinkGraph.exe`. Залиште папку `_internal` поруч із програмою.

Python уже є в обох збірках. Якщо вікно не відкривається, перевірте, чи встановлено [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Журнал запуску можна знайти в `%LOCALAPPDATA%\LinkGraph\startup.log`.

Обидві збірки v2.0.0 **без цифрового підпису**. Щоб перевірити завантаження, відкрийте PowerShell у папці з файлом і порівняйте його хеш із [SHA256SUMS.txt](https://github.com/Liubomyr2006/Link-Graph/releases/download/v2.0.0/SHA256SUMS.txt).

```powershell
Get-FileHash .\LinkGraph-2.0.0-* -Algorithm SHA256
```

Якщо хеш не збігається, не запускайте файл. Збіг підтверджує цілісність завантаження, але не засвідчує особу видавця.

## Приклад зі скриншота

Щоб відкрити `Aurora / 01`, натисніть **Відкрити приклад** на головному екрані. Це окрема справа з вигаданими даними.

Між профілем `Mira` й доменом `aurora.example` немає прямої лінії. Виберіть їх у панелі **Аналіз графа** праворуч і натисніть **Спільні сусіди**. На графі підсвітяться `Aurora` та репозиторій `Index`.

Тепер виберіть `Notes` і `Index` та натисніть **Найкоротший шлях**. Вийде `Notes → Studio → Mira → Index`. Під час пошуку програма ігнорує напрямок стрілок.

## Власна справа

Виберіть **Нова справа** на головному екрані. Додайте вузли вручну або введіть нік GitHub, електронну адресу чи домен у поле пошуку ліворуч. Для зв’язку натисніть **З’єднати** й виберіть два вузли. У властивостях вузла можна записати джерело, залишити нотатку та вказати, наскільки ви довіряєте інформації.

Якщо один документ стосується кількох вузлів, утримуйте `Shift`, виділіть їх і натисніть **Додати доказ**. Достатньо завантажити файл один раз. Для вкладень можна перевірити SHA-256, а PNG, JPEG, GIF і PDF відкриваються прямо в програмі.

Кнопка **Порівняти справи** зіставляє тип і підпис вузла. Наприклад, `Mira` та `mira` збігаються, якщо обидва вузли мають тип «Профіль». Якщо один із них має тип «Нікнейм», це вже різні записи.

<details>
<summary>Клавіші, автозбереження й історія версій</summary>

| Клавіші | Дія |
| --- | --- |
| `Ctrl+S` | Зберегти |
| `Ctrl+Z`, `Ctrl+Y` | Скасувати або повторити зміну |
| `F` | Вмістити весь граф у вікно |
| `+`, `-` | Змінити масштаб |
| `Delete`, `Backspace` | Видалити вибране |
| `Esc` | Вийти з режиму з’єднання й зняти виділення |

Автозбереження спрацьовує через 1,25 с після останньої зміни. Навіть якщо його вимкнути, програма збереже граф перед експортом, додаванням файлів або переходом до іншої справи.

У разі конфлікту версій завантажте JSON із власними змінами, перш ніж оновити сторінку. Щоб повернутися до попереднього стану, відкрийте **Історію версій** і натисніть **Відновити**. У списку з’явиться нова версія, а старі залишаться доступними.

</details>

## Як перенести справи на інший комп’ютер

Встановлена програма й Portable користуються однією базою. Якщо скопіювати лише папку Portable, справи залишаться на старому комп’ютері.

Для однієї справи виберіть **Експорт → ZIP**. До архіву потраплять поточний граф, коментарі, перелік змін, вкладення й контрольні суми. Якщо файли не потрібні, виберіть **JSON**. Імпорт обох форматів створить нову справу з власною історією.

Щоб перенести всі справи разом з усіма версіями, на головному екрані натисніть **Резервна копія бази**. Програма покаже шлях до копії.

<details>
<summary>Де лежить база і як відновити її з копії</summary>

За замовчуванням файл бази лежить у `%LOCALAPPDATA%\LinkGraph\linkgraph-v2.sqlite3` на Windows і в `~/.local/share/LinkGraph/linkgraph-v2.sqlite3` на Linux та macOS. Іншу папку можна задати через `LINK_GRAPH_HOME`.

Якщо в базі є справи, під час першого запуску за добу програма створює копію в папці `backups`. Вона зберігає сім останніх щоденних копій і всі ручні. Видалення справи не зачіпає попередні копії.

Перед відновленням закрийте Link Graph. Збережіть поточну базу окремо й покладіть копію на її місце під назвою `linkgraph-v2.sqlite3`.

</details>

## Звіти й обмеження

Олівець біля назви справи відкриває поля для опису й висновків. Звіт можна зберегти у PDF, DOCX або HTML. Назви полів у звітах англійською. CSV підійде для таблиць, PNG для зображення, а GraphML для роботи в іншому редакторі графів.

В одній справі може бути до 10 000 вузлів і 30 000 зв’язків. Ліміт на вкладення або JSON становить 25 МіБ. Під час імпорту ZIP загальний розмір розпакованих файлів не має перевищувати 256 МіБ.

## Як перенести дані з 1.0

Закрийте стару версію та скопіюйте всю папку разом із `cases`, `evidence`, `project.json` і `link_graph.db`. У папці з новим `LinkGraph.exe` відкрийте PowerShell і вкажіть шлях до копії.

```powershell
.\LinkGraph.exe --migrate "C:\Projects\Link-Graph-v1"
```

Імпортер переносить коментарі та файли, на які посилаються вузли. З `project.json` він створює окрему справу. Повторний запуск із тим самим шляхом пропускає вже перенесені справи.

У версії 1.0 різні справи могли перезаписати файли з однаковими назвами. Після імпорту перевірте вкладення й журнал `%LOCALAPPDATA%\LinkGraph\migration.log`.

## Мережеві запити

Під час пошуку Link Graph передає нік або електронну адресу до GitHub. За потреби можна задати `GITHUB_TOKEN`. Доменні імена програма перевіряє через DNS. Коли ви запитуєте метадані сторінки, Link Graph звертається до вказаного сайту.

Link Graph не шифрує базу й резервні копії. Перед тим як комусь передати справу, перегляньте вкладення та коментарі. [Політика конфіденційності](PRIVACY.md)

## Запуск з коду

[![Tests](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml/badge.svg?branch=desktop-v2)](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/tests.yml)
[![Windows Desktop](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml/badge.svg?branch=desktop-v2)](https://github.com/Liubomyr2006/Link-Graph/actions/workflows/desktop.yml)

```bash
git clone https://github.com/Liubomyr2006/Link-Graph.git
cd Link-Graph
```

На Windows із Python 3.12 x64 запустіть `Start.cmd` для окремого вікна або `.\start.ps1 -Browser` для браузера. Скрипт сам встановить залежності.

На Linux і macOS для запуску в браузері підійде Python 3.12, 3.13 або 3.14.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

У браузері відкрийте [127.0.0.1:8000](http://127.0.0.1:8000). У сервера немає автентифікації. Не відкривайте порт у зовнішню мережу.

[Тести й збірка](CONTRIBUTING.md) · [Архітектура](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Зміни](CHANGELOG.md) · [Безпека](SECURITY.md) · [MIT](LICENSE)

## Code signing policy

Link Graph’s author, [Liubomyr2006](https://github.com/Liubomyr2006), reviews external contributions and manually approves each signing request. The project requires MFA on both GitHub and SignPath. The [signing workflow](docs/SIGNING.md) covers only the Windows installer built on GitHub Actions.

Link Graph has applied to SignPath Foundation. Version 2.0.0 is unsigned. If approved, signed releases will include this credit.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
