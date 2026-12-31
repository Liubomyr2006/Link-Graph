export const languages = { uk: "UA", en: "EN", de: "DE", fr: "FR", ru: "RU", zh: "中文" };
const lang = Object.hasOwn(languages, localStorage.language) ? localStorage.language : "uk";
document.documentElement.lang = lang;
const col = Object.keys(languages).indexOf(lang) + 1;
const labels = new Map(
  `lab|Розслідування|Investigation|Ermittlung|Enquête|Расследование|调查
trust|Надійність джерела, %|Source reliability, %|Zuverlässigkeit, %|Fiabilité, %|Надёжность, %|可靠性, %
profiles|Профілі|Profiles|Profile|Profils|Профили|档案
profileCard|Картка об’єкта|Entity profile|Objektprofil|Fiche de l’objet|Карточка объекта|对象档案
full_name|Повне ім’я або назва|Full name|Vollständiger Name|Nom complet|Полное имя или название|全名
aliases|Псевдоніми|Aliases|Aliasse|Alias|Псевдонимы|别名
contacts|Контакти|Contacts|Kontakte|Coordonnées|Контакты|联系方式
organizations|Організації|Organizations|Organisationen|Organisations|Организации|组织
organization_ids|Організації на графі|Organizations on the graph|Organisationen im Graphen|Organisations du graphe|Организации на графе|图中的组织
places|Місця|Places|Orte|Lieux|Места|地点
sources|Джерела|Sources|Quellen|Sources|Источники|来源
documents|Документи та посилання|Documents and links|Dokumente und Links|Documents et liens|Документы и ссылки|文档与链接
photo|Фотографія|Photo|Foto|Photo|Фотография|照片
clearPhoto|Прибрати фото|Remove photo|Foto entfernen|Retirer la photo|Убрать фото|移除照片
lineHelp|Кожен запис з нового рядка|One entry per line|Ein Eintrag pro Zeile|Une entrée par ligne|Каждая запись с новой строки|每行一项
hypotheses|Гіпотези|Hypotheses|Hypothesen|Hypothèses|Гипотезы|假设
newTheory|Нова гіпотеза|New hypothesis|Neue Hypothese|Nouvelle hypothèse|Новая гипотеза|新建假设
manualStatus|Статус обираєш ти. Кількість доказів його не змінює.|You set the status. Evidence counts do not change it.|Den Status legst du unabhängig von der Anzahl der Belege fest.|Le nombre de preuves ne modifie pas le statut choisi.|Статус задаёшь ты. Число доказательств его не меняет.|状态由你设置，不受证据数量影响。
hypothesisHint|Запиши припущення та додай докази за і проти.|Record a claim and add evidence for and against it.|Halte eine Vermutung und die Belege dafür und dagegen fest.|Notez une hypothèse et les preuves pour et contre.|Запиши предположение и добавь доказательства за и против.|记录假设并添加正反证据。
statement|Формулювання|Statement|Aussage|Énoncé|Формулировка|陈述
open|На розгляді|Open|Offen|En cours|На рассмотрении|待定
confirmed|Підтверджено|Confirmed|Bestätigt|Confirmée|Подтверждена|已证实
rejected|Спростовано|Rejected|Widerlegt|Réfutée|Опровергнута|已否定
paused|Відкладено|On hold|Zurückgestellt|En attente|Отложена|已搁置
facts|Докази|Evidence|Belege|Preuves|Доказательства|证据
needsCheck|До перевірки|To verify|Zu prüfen|À vérifier|К проверке|待核实
addFact|Додати факт|Add fact|Fakt hinzufügen|Ajouter un fait|Добавить факт|添加事实
verdict|Оцінка|Assessment|Bewertung|Évaluation|Оценка|判断
factText|Що вдалося з’ясувати?|What did you find?|Was wurde festgestellt?|Qu’avez-vous trouvé ?|Что удалось выяснить?|发现了什么？
evidenceNode|Вузол або файл|Node or file|Knoten oder Datei|Nœud ou fichier|Узел или файл|节点或文件
evidenceEvent|Подія|Event|Ereignis|Événement|Событие|事件
demoClaim|Mira працювала над Index у складі Studio|Mira worked on Index at Studio|Mira arbeitete bei Studio an Index|Mira a travaillé sur Index chez Studio|Mira работала над Index в Studio|Mira 在 Studio 参与了 Index 项目
advanced|Розширений аналіз|Advanced analysis|Erweiterte Analyse|Analyse avancée|Расширенный анализ|高级分析
neighbors|Сусідів|Neighbors|Nachbarn|Voisins|Соседей|相邻节点
keyNodes|Ключові вузли|Key nodes|Schlüsselknoten|Nœuds clés|Ключевые узлы|关键节点
keyNodesHelp|PageRank оцінює роль вузла за кількістю та важливістю сусідів. Стрілки не враховано.|PageRank weighs both the number and rank of neighbors. Direction is ignored.|PageRank gewichtet Anzahl und Rang der Nachbarn ohne Pfeilrichtung.|PageRank pondère le nombre et le rang des voisins sans tenir compte du sens.|PageRank учитывает число и значимость соседей без направления стрелок.|PageRank 综合邻居的数量和重要性，不考虑方向。
communities|Кластери|Clusters|Cluster|Groupes|Кластеры|群组
communitiesHelp|Колір позначає групу щільно пов’язаних вузлів. Групи обчислено за структурою графа.|Colors show estimated communities of closely connected nodes.|Farben zeigen rechnerisch ermittelte Gruppen eng vernetzter Knoten.|Les couleurs indiquent des groupes estimés de nœuds proches.|Цвета показывают группы тесно связанных узлов по структуре графа.|颜色表示按连接密度估算的群组。
connectors|Посередники|Connectors|Vermittler|Intermédiaires|Посредники|连接点
connectorsHelp|Точка розриву з’єднує частини графа, які без неї розділяться. Також показано вузли з сусідами в інших кластерах.|Removing a cut vertex disconnects part of the graph. Other entries link different clusters.|Ein Schnittknoten hält Teile des Graphen zusammen. Weitere Einträge verbinden Cluster.|La suppression d’un point d’articulation sépare le graphe. Les autres entrées relient des groupes.|Точка разрыва удерживает части графа вместе. Остальные узлы соединяют кластеры.|删除割点会使部分图断开。也列出跨群连接的节点。
cutPoint|Точка розриву|Cut vertex|Schnittknoten|Point d’articulation|Точка разрыва|割点
otherGroups|Інших груп|Other clusters|Weitere Cluster|Autres groupes|Других групп|其他群组
cycles|Цикли|Cycles|Zyklen|Cycles|Циклы|环
cyclesHelp|Незалежні замкнені шляхи без урахування напрямку. Натисни на цикл, щоб побачити його на графі.|Independent cycles ignoring direction. Select one to highlight its edges.|Unabhängige ungerichtete Zyklen. Zum Hervorheben anklicken.|Cycles indépendants non orientés. Sélectionnez un cycle pour le surligner.|Независимые циклы без учёта направления. Выбери цикл для подсветки.|不考虑方向的独立环。点击以高亮显示。
routes|Усі шляхи|All paths|Alle Pfade|Tous les chemins|Все пути|所有路径
routesHelp|Шляхи без повторів вузлів, по 30 результатів за раз.|Simple paths, 30 results at a time.|Einfache Pfade, 30 Ergebnisse pro Seite.|Chemins sans répétition, par lots de 30.|Пути без повторов узлов, по 30 за раз.|不重复节点的路径，每次显示 30 条。
startNode|Початок|Start|Start|Départ|Начало|起点
endNode|Кінець|End|Ziel|Arrivée|Конец|终点
depth|Максимум зв’язків (1-12)|Max connections (1-12)|Max. Verbindungen (1-12)|Liens maximum (1-12)|Максимум связей (1-12)|最大连接数 (1-12)
direction|Враховувати напрямок|Follow arrows|Richtung beachten|Suivre les flèches|Учитывать направление|考虑方向
wholeCase|Усі зв’язки|All links|Alle Verbindungen|Tous les liens|Все связи|全部连接
showMore|Показати ще|Show more|Mehr anzeigen|Voir plus|Показать ещё|显示更多
changePassword|Змінити пароль|Change password|Passwort ändern|Changer le mot de passe|Изменить пароль|更改密码
oldPassword|Поточний пароль|Current password|Aktuelles Passwort|Mot de passe actuel|Текущий пароль|当前密码
oldCopies|Для старих копій залишиться попередній пароль.|Previous backups still use the old password.|Alte Sicherungen behalten das bisherige Passwort.|Les anciennes sauvegardes gardent leur mot de passe.|Для старых копий сохранится прежний пароль.|原备份仍使用旧密码。
casePack|Зашифрована справа|Encrypted case|Verschlüsselter Fall|Dossier chiffré|Зашифрованное дело|加密案件
archiveHint|Окремий пароль від 10 символів. Без нього архів не відновити.|Choose an archive password of at least 10 characters. No recovery.|Archivpasswort mit mindestens 10 Zeichen. Keine Wiederherstellung.|Mot de passe de 10 caractères minimum. Aucune récupération.|Пароль архива от 10 символов. Восстановление невозможно.|设置至少 10 个字符的存档密码，无法找回。
badArchive|Хибний пароль або пошкоджений архів|Wrong password or damaged archive|Falsches Passwort oder beschädigtes Archiv|Mot de passe erroné ou archive endommagée|Неверный пароль или повреждённый архив|密码错误或文件损坏
importProtected|Пароль архіву стане паролем нової справи.|The archive password will protect the imported case.|Das Archivpasswort schützt den importierten Fall.|Le mot de passe de l’archive protégera la copie.|Пароль архива станет паролем нового дела.|存档密码将用于保护导入案件。
clearFiles|Експорт без пароля|Unencrypted exports|Unverschlüsselte Exporte|Exports non chiffrés|Экспорт без пароля|未加密导出
redact|Приховати персональні дані|Hide personal data|Personendaten ausblenden|Masquer les données personnelles|Скрыть личные данные|隐藏个人数据
privacyHint|У звіті залишиться схема з номерами замість назв. За формою графа іноді можна впізнати справу.|Only numbered nodes and connections remain. The pattern may still identify the case.|Nur nummerierte Knoten und Verbindungen bleiben. Das Muster kann erkennbar sein.|Seuls les nœuds numérotés et leurs liens restent. Le graphe peut être reconnaissable.|Останутся номера и связи. Дело иногда можно узнать по структуре графа.|仅保留编号和连接，图形仍可能暴露案件身份。
backupSecure|Зашифрована копія всієї бази|Encrypt entire database backup|Gesamte Sicherung verschlüsseln|Chiffrer toute la sauvegarde|Зашифрованная копия всей базы|加密整个数据库备份
backupLocal|Локальна копія SQLite|Local SQLite copy|Lokale SQLite-Kopie|Copie SQLite locale|Локальная копия SQLite|本地 SQLite 副本
backupUnpack|Розпакувати .lgbackup|Unpack .lgbackup|.lgbackup entpacken|Déchiffrer .lgbackup|Распаковать .lgbackup|解包 .lgbackup
backupHint|Щоденні копії зберігають захист окремих справ. Для шифрування всієї бази вибери .lgbackup.|Daily copies retain per-case protection. Use .lgbackup to encrypt the entire backup.|Tägliche Kopien behalten den Fallschutz. Für die gesamte Sicherung .lgbackup wählen.|Les copies quotidiennes gardent la protection par dossier. Choisissez .lgbackup pour tout chiffrer.|Ежедневные копии сохраняют защиту отдельных дел. Для всей базы выбери .lgbackup.|每日副本保留案件密码，使用 .lgbackup 可加密整个备份。
backupWarning|Збережи SQLite окремо. Закрий програму перед заміною бази. Паролі окремих справ зберігаються.|Save SQLite separately. Close the app before replacing the database. Case passwords still apply.|SQLite separat speichern. App vor dem Austausch schließen. Fallpasswörter bleiben gültig.|Enregistrez SQLite à part. Fermez l’application avant de remplacer la base. Les mots de passe restent valides.|Сохрани SQLite отдельно. Закрой приложение перед заменой базы. Пароли дел сохранятся.|单独保存 SQLite。替换数据库前关闭程序。案件密码仍然有效。
screenKey|Пароль вікна|Window password|Fensterpasswort|Mot de passe de la fenêtre|Пароль окна|窗口密码
screenHint|Захист лише цього вікна до перезапуску. Щоб захистити дані на диску, зашифруй справу.|Only locks this window until restart. Encrypt cases to protect stored data.|Nur bis zum Neustart. Für gespeicherte Daten den Fall verschlüsseln.|Verrou valable jusqu’au redémarrage. Chiffrez les dossiers pour protéger les fichiers.|Только до перезапуска. Для защиты данных зашифруй дело.|仅锁定当前窗口至重启。请加密案件以保护数据。
graphView|Граф|Graph|Graph|Graphe|Граф|关系图
chronology|Хронологія|Timeline|Zeitachse|Chronologie|Хронология|时间线
geoView|Карта|Map|Karte|Carte|Карта|地图
events|Події|Events|Ereignisse|Événements|События|事件
eventAdd|Нова подія|New event|Neues Ereignis|Nouvel événement|Новое событие|新建事件
eventEdit|Редагувати подію|Edit event|Ereignis bearbeiten|Modifier l’événement|Изменить событие|编辑事件
eventName|Назва події|Event title|Titel|Titre|Название события|事件名称
at|Дата й час (UTC)|Date and time (UTC)|Datum und Uhrzeit (UTC)|Date et heure (UTC)|Дата и время (UTC)|日期和时间 (UTC)
place|Місце або місто|Place or city|Ort oder Stadt|Lieu ou ville|Место или город|地点或城市
lat|Широта|Latitude|Breitengrad|Latitude|Широта|纬度
lon|Довгота|Longitude|Längengrad|Longitude|Долгота|经度
noChange|Без змін|No change|Unverändert|Sans modification|Без изменений|不变
starts|З’явився|Started|Beginn|Début|Появилась|开始
ends|Завершився|Ended|Ende|Fin|Завершилась|结束
eventHint|Зв’язки без подій видно весь час.|Connections without events are always visible.|Verbindungen ohne Ereignisse bleiben sichtbar.|Les liens sans événement restent visibles.|Связи без событий видны всегда.|未关联事件的连线始终可见。
removeEvent|Видалити цю подію? Граф залишиться.|Delete this event? The graph will remain.|Ereignis löschen? Der Graph bleibt.|Supprimer cet événement et conserver le graphe ?|Удалить событие? Граф останется.|删除事件并保留关系图？
play|Відтворити|Play|Abspielen|Lecture|Воспроизвести|播放
pause|Пауза|Pause|Pause|Pause|Пауза|暂停
prevStep|Назад|Previous|Zurück|Précédent|Назад|上一步
nextStep|Далі|Next|Weiter|Suivant|Далее|下一步
initial|До першої події|Before first event|Vor dem ersten Ereignis|Avant le premier événement|До первого события|首个事件之前
emptyEvents|Додай подію та вкажи, які зв’язки змінилися.|Add an event and select the connections that changed.|Ereignis und geänderte Verbindungen hinzufügen.|Ajoutez un événement et les liens modifiés.|Добавь событие и укажи изменения связей.|添加事件并选择变化的连接。
mapHint|Натисни на карту, щоб додати подію.|Click the map to add an event.|Für ein Ereignis auf die Karte klicken.|Cliquez pour ajouter un événement.|Нажми на карту, чтобы добавить событие.|点击地图添加事件。
route|Маршрут|Route|Route|Trajet|Маршрут|路线
straight|По прямій|Straight line|Luftlinie|À vol d’oiseau|По прямой|直线
noCoords|Без координат|No coordinates|Keine Koordinaten|Sans coordonnées|Без координат|无坐标
km|км|km|km|km|км|公里
entityTypes|Власні типи|Custom types|Eigene Typen|Types personnalisés|Свои типы|自定义类型
typeNew|Створити тип|New type|Neuer Typ|Nouveau type|Создать тип|新建类型
typeName|Назва типу|Type name|Typname|Nom du type|Название типа|类型名称
nodeKind|Вузол|Node|Knoten|Nœud|Узел|节点
edgeKind|Зв’язок|Connection|Verbindung|Lien|Связь|连接
symbol|Іконка|Icon|Symbol|Icône|Значок|图标
attrs|Властивості, кожна з нового рядка|Properties, one per line|Eigenschaften, eine pro Zeile|Propriétés, une par ligne|Свойства, по одному в строке|属性，每行一个
usedType|Тип використовується. Спочатку зміни пов’язані записи.|Type in use. Reassign items before deleting a type or field.|Typ wird verwendet. Einträge zuerst ändern.|Type utilisé. Modifiez les éléments liés.|Тип используется. Измени связанные записи.|请先更改相关条目。
typesHint|Створи тип для цієї справи, наприклад «Організація» з полем «Адреса».|Create a type for this case, e.g. Company with an Address field.|Typ für diesen Fall anlegen, z. B. Firma mit Adresse.|Créez un type, par exemple Société avec une adresse.|Добавь тип для дела, например «Компания» с адресом.|为此案件创建类型，例如带地址的公司。
protect|Зашифрувати справу|Encrypt case|Fall verschlüsseln|Chiffrer le dossier|Зашифровать дело|加密案件
lock|Заблокувати|Lock|Sperren|Verrouiller|Заблокировать|锁定
unlock|Розблокувати|Unlock|Entsperren|Déverrouiller|Разблокировать|解锁
protectedCase|Захищена справа|Locked case|Gesperrter Fall|Dossier verrouillé|Закрытое дело|已锁定案件
password|Пароль|Password|Passwort|Mot de passe|Пароль|密码
confirmPassword|Повтори пароль|Confirm password|Passwort bestätigen|Confirmer le mot de passe|Повтори пароль|确认密码
wrongPassword|Неправильний пароль|Incorrect password|Falsches Passwort|Mot de passe incorrect|Неверный пароль|密码错误
passwordMismatch|Паролі не збігаються|Passwords do not match|Passwörter stimmen nicht überein|Mots de passe différents|Пароли не совпадают|密码不一致
passwordHelp|Від 10 символів. Відновити пароль неможливо. Старі копії та експорт залишаться без шифрування.|At least 10 characters. No password recovery. Earlier backups and exports stay unencrypted.|Mindestens 10 Zeichen. Keine Wiederherstellung. Alte Kopien und Exporte bleiben unverschlüsselt.|10 caractères minimum. Aucune récupération. Les anciennes copies et les exports restent en clair.|От 10 символов. Восстановление невозможно. Старые копии и экспорт останутся без шифрования.|至少10个字符。密码无法找回。旧备份和导出文件不会被加密。
clearExport|Цей файл буде без пароля. Збережи його в безпечному місці.|This file will be unencrypted. Store it somewhere safe.|Diese Datei ist unverschlüsselt. Sicher aufbewahren.|Ce fichier sera en clair. Conservez-le en lieu sûr.|Этот файл будет без пароля. Храни его в безопасном месте.|此文件未加密，请妥善保管。
dashboard|Огляд|Overview|Übersicht|Aperçu|Обзор|概览
theme|Змінити тему|Change theme|Design wechseln|Changer le thème|Сменить тему|更改主题
workspace|Мої розслідування|My investigations|Meine Ermittlungen|Mes enquêtes|Мои расследования|我的调查
local|Локальна база|Local database|Lokale Datenbank|Base locale|Локальная база|本地数据库
new|Нова справа|New case|Neuer Fall|Nouvelle affaire|Новое дело|新建案件
create|Створити|Create|Erstellen|Créer|Создать|创建
import|Імпорт|Import|Importieren|Importer|Импорт|导入
importHint|ZIP містить вкладення. JSON зберігає граф без файлів. Імпорт створює нову справу.|ZIP includes files. JSON stores the graph without attachments. Import creates a new case.|ZIP enthält Dateien. JSON enthält nur den Graph. Import erstellt einen neuen Fall.|ZIP inclut les fichiers. JSON conserve le graphe seul. Import dans une nouvelle affaire.|ZIP включает файлы. JSON сохраняет граф без файлов. Импорт создаёт новое дело.|ZIP 包含附件。JSON 仅保存图。导入将创建新案件。
cases|Справи|Cases|Fälle|Affaires|Дела|案件
nodes|Вузли|Nodes|Knoten|Nœuds|Узлы|节点
edges|Зв’язки|Connections|Verbindungen|Liens|Связи|连接
files|Файли|Files|Dateien|Fichiers|Файлы|文件
recent|Останні справи|Recent cases|Letzte Fälle|Affaires récentes|Последние дела|最近案件
findCase|Пошук у справах|Search cases|Fälle suchen|Rechercher|Поиск по делам|搜索案件
example|Відкрити приклад|Open example|Beispiel öffnen|Ouvrir un exemple|Открыть пример|打开示例
backup|Резервна копія бази|Back up database|Datenbank sichern|Sauvegarder la base|Резервная копия базы|备份数据库
deleteCase|Видалити справу|Delete case|Fall löschen|Supprimer le dossier|Удалить дело|删除案件
confirm|Видалити разом з усіма версіями й файлами?|Delete all versions and files?|Alle Versionen und Dateien löschen?|Supprimer toutes les versions et les fichiers ?|Удалить со всеми версиями и файлами?|删除所有版本和文件？
empty|Нічого не знайдено|No results|Keine Ergebnisse|Aucun résultat|Ничего не найдено|没有结果
save|Зберегти|Save|Speichern|Enregistrer|Сохранить|保存
export|Експорт|Export|Exportieren|Exporter|Экспорт|导出
saving|Збереження…|Saving…|Speichern…|Enregistrement…|Сохранение…|正在保存
pending|Не збережено|Unsaved|Ungespeichert|Non enregistré|Не сохранено|未保存
saved|Збережено|Saved|Gespeichert|Enregistré|Сохранено|已保存
leave|Закрити без збереження?|Close without saving?|Ohne Speichern schließen?|Fermer sans enregistrer ?|Закрыть без сохранения?|不保存就关闭？
loading|Пошук…|Searching…|Suche…|Recherche…|Поиск…|正在搜索
query|Нік GitHub, email, домен|GitHub user, email, domain|GitHub, E-Mail, Domain|GitHub, e-mail, domaine|GitHub, email, домен|GitHub、邮箱、域名
search|Пошук|Search|Suche|Rechercher|Поиск|搜索
metadata|Про справу|Case details|Falldaten|Détails|О деле|案件详情
name|Назва справи|Case name|Fallname|Nom de l’affaire|Название дела|案件名称
description|Опис|Description|Beschreibung|Description|Описание|描述
conclusions|Висновки|Conclusions|Ergebnis|Conclusions|Выводы|结论
auto|Автозбереження|Autosave|Automatisch speichern|Sauvegarde auto|Автосохранение|自动保存
add|Додати вузол|Add node|Knoten hinzufügen|Ajouter|Добавить узел|添加节点
link|З’єднати|Connect|Verbinden|Relier|Связать|连接
linkHint|Вибери два вузли або перетягни лінію між ними|Pick two nodes or drag between them|Zwei Knoten auswählen oder verbinden|Sélectionnez deux nœuds ou reliez-les|Выбери два узла или соедини их|选择两个节点或拖动连接
attach|Додати доказ|Add evidence|Beleg hinzufügen|Ajouter une preuve|Добавить материал|添加证据
evidence|Докази|Evidence|Belege|Preuves|Материалы|证据
filter|Знайти вузол або тег|Find node or tag|Knoten oder Tag|Nœud ou étiquette|Найти узел или тег|查找节点或标签
all|Усі типи|All types|Alle Typen|Tous les types|Все типы|全部类型
start|Додай перший вузол|Add the first node|Ersten Knoten hinzufügen|Ajoutez le premier nœud|Добавь первый узел|添加第一个节点
hint|Вибери вузол або зв’язок на графі. Для множинного вибору утримуй Shift.|Select a node or connection. Hold Shift to select several.|Knoten oder Kante auswählen. Umschalt für Mehrfachauswahl.|Sélectionnez un nœud ou un lien. Maj pour la sélection multiple.|Выбери узел или связь. Для нескольких удерживай Shift.|选择节点或连接。按住 Shift 多选。
inspect|Властивості|Properties|Eigenschaften|Propriétés|Свойства|属性
analysis|Аналіз графа|Graph analysis|Graphanalyse|Analyse|Анализ графа|图分析
timeline|Історія версій|Revision history|Versionsverlauf|Historique|История версий|版本历史
comments|Коментарі|Comments|Kommentare|Commentaires|Комментарии|评论
comment|Коментар|Comment|Kommentar|Commentaire|Комментарий|评论
send|Додати коментар|Post comment|Kommentieren|Publier|Добавить комментарий|发表评论
restore|Відновити|Restore|Wiederherstellen|Restaurer|Восстановить|恢复
restoreHint|Ця версія стане поточною. Історія збережеться.|Restore as a new revision. History is kept.|Als neue Version wiederherstellen. Der Verlauf bleibt erhalten.|Restaurer en gardant l’historique.|Восстановить как новую версию с историей.|恢复为新版本，保留历史记录。
selected|Вибрано|Selected|Ausgewählt|Sélection|Выбрано|已选择
input|Загальний|General|Allgemein|Général|Общий|通用
username|Нікнейм|Username|Benutzername|Pseudo|Никнейм|用户名
domain|Домен|Domain|Domain|Domaine|Домен|域名
profile|Профіль|Profile|Profil|Profil|Профиль|个人资料
repository|Репозиторій|Repository|Repository|Dépôt|Репозиторий|仓库
image|Фото|Image|Bild|Image|Фото|图片
file|Файл|File|Datei|Fichier|Файл|文件
folder|Папка|Folder|Ordner|Dossier|Папка|文件夹
url|Посилання|Link|Link|Lien|Ссылка|链接
label|Підпис|Label|Beschriftung|Libellé|Подпись|标签
type|Тип|Type|Typ|Type|Тип|类型
source|Джерело|Source|Quelle|Source|Источник|来源
note|Нотатка|Note|Notiz|Note|Заметка|笔记
tag|Тег|Tag|Tag|Étiquette|Тег|标签
group|Група|Group|Gruppe|Groupe|Группа|组
groups|Групи|Groups|Gruppen|Groupes|Группы|组
status|Статус|Status|Status|Statut|Статус|状态
newStatus|Новий|New|Neu|Nouveau|Новый|新增
verified|Перевірено|Verified|Bestätigt|Vérifié|Проверено|已验证
suspicious|Сумнівний|Uncertain|Unsicher|Incertain|Сомнительный|不确定
resolved|Завершено|Resolved|Erledigt|Résolu|Завершено|已解决
confidence|Достовірність, %|Confidence, %|Vertrauen, %|Fiabilité, %|Достоверность, %|可信度 %
size|Розмір|Size|Größe|Taille|Размер|大小
color|Колір|Color|Farbe|Couleur|Цвет|颜色
relation|Тип зв’язку|Relation|Beziehung|Relation|Тип связи|关系
related|Пов’язано|Related|Verbunden|Lié|Связано|相关
supports|Підтверджує|Supports|Bestätigt|Confirme|Подтверждает|支持
contradicts|Заперечує|Contradicts|Widerspricht|Contredit|Опровергает|反驳
possible|Можливо|Possible|Möglich|Possible|Возможно|可能
owns|Володіє|Owns|Besitzt|Possède|Владеет|拥有
both|Двосторонній|Bidirectional|Beidseitig|Bidirectionnel|Двусторонний|双向
edit|Редагувати|Edit|Bearbeiten|Modifier|Изменить|编辑
pin|Закріпити|Pin|Fixieren|Épingler|Закрепить|固定
unpin|Відкріпити|Unpin|Lösen|Détacher|Открепить|取消固定
remove|Видалити|Delete|Löschen|Supprimer|Удалить|删除
expand|Розширити|Expand|Erweitern|Développer|Расширить|展开
visit|Відкрити джерело|Open source|Quelle öffnen|Voir la source|Открыть источник|打开来源
meta|Метадані сторінки|Page metadata|Metadaten|Métadonnées|Метаданные|网页元数据
preview|Переглянути|Preview|Vorschau|Aperçu|Просмотр|预览
verify|Перевірити SHA-256|Verify SHA-256|SHA-256 prüfen|Vérifier SHA-256|Проверить SHA-256|验证 SHA-256
valid|Контрольна сума збігається|Checksum matches|Prüfsumme stimmt|Somme correcte|Сумма совпадает|校验通过
damaged|Файл пошкоджено|File damaged|Datei beschädigt|Fichier endommagé|Файл повреждён|文件损坏
download|Завантажити|Download|Herunterladen|Télécharger|Скачать|下载
undirected|Аналіз ігнорує напрямок стрілок.|Analysis ignores arrow direction.|Pfeilrichtung wird ignoriert.|Analyse sans orientation.|Без учёта направления.|分析忽略方向。
path|Найкоротший шлях|Shortest path|Kürzester Weg|Chemin le plus court|Кратчайший путь|最短路径
common|Спільні сусіди|Common neighbors|Gemeinsame Nachbarn|Voisins communs|Общие соседи|共同邻居
duplicates|Дублікати|Duplicates|Duplikate|Doublons|Дубликаты|重复项
degree|Найбільше сусідів|Most neighbors|Meiste Nachbarn|Plus de voisins|Больше всего соседей|邻居最多
components|Групувати за зв’язками|Group by connectivity|Nach Zusammenhang gruppieren|Grouper par connexions|Группировать по связям|按连通性分组
compare|Порівняти справи|Compare cases|Fälle vergleichen|Comparer|Сравнить дела|比较案件
shared|Спільні вузли|Shared nodes|Gemeinsame Knoten|Nœuds communs|Общие узлы|共同节点
layout|Розташування|Layout|Anordnung|Disposition|Расположение|布局
cluster|Кластер|Cluster|Cluster|Grappe|Кластер|聚类
tree|Ієрархія|Hierarchy|Hierarchie|Hiérarchie|Иерархия|层级
circle|Коло|Circle|Kreis|Cercle|Круг|圆形
grid|Сітка|Grid|Raster|Grille|Сетка|网格
left|Ліва панель|Left panel|Linke Leiste|Panneau gauche|Левая панель|左侧栏
right|Права панель|Right panel|Rechte Leiste|Panneau droit|Правая панель|右侧栏
undo|Скасувати|Undo|Rückgängig|Annuler|Отменить|撤销
redo|Повторити|Redo|Wiederholen|Rétablir|Повторить|重做
fit|Вмістити граф|Fit graph|Einpassen|Ajuster|Вместить граф|适应画布
in|Наблизити|Zoom in|Vergrößern|Agrandir|Приблизить|放大
out|Віддалити|Zoom out|Verkleinern|Réduire|Отдалить|缩小
full|Повний екран|Fullscreen|Vollbild|Plein écran|Полный экран|全屏
close|Закрити|Close|Schließen|Fermer|Закрыть|关闭
move|Переміщення|Move|Verschieben|Déplacement|Перемещение|移动
invalid|Некоректні дані|Invalid data|Ungültige Daten|Données incorrectes|Некорректные данные|数据无效
sizeError|Перевищено розмір файлу|File too large|Datei zu groß|Fichier trop grand|Файл слишком большой|文件过大
conflict|Є новіша версія. Експортуй зміни перед оновленням.|Newer version exists. Export changes before reloading.|Neuere Version vorhanden. Vor Neuladen exportieren.|Version plus récente. Exportez avant actualisation.|Есть новая версия. Экспортируй изменения до перезагрузки.|有更新版本，请先导出更改。
limit|Ліміт запитів|Rate limit|Anfragelimit|Limite atteinte|Лимит запросов|请求过多
missing|Не знайдено|Not found|Nicht gefunden|Introuvable|Не найдено|未找到
error|Не вдалося виконати дію|Operation failed|Fehler|Échec|Ошибка|操作失败`
    .split("\n")
    .map((line) => {
      const parts = line.split("|");
      return [parts[0], parts[col]];
    }),
);
export const t = (k) => labels.get(k) ?? (k === "dns" ? "DNS" : k === "email" ? "Email" : k || "");
