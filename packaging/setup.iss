[Setup]
AppId=LinkGraph.Desktop
AppName=Link Graph
AppVersion=0.4.1
VersionInfoVersion=0.4.1.0
VersionInfoProductName=Link Graph
VersionInfoProductVersion=0.4.1.0
VersionInfoProductTextVersion=0.4.1.0
VersionInfoDescription=Link Graph Setup
AppPublisher=Link Graph
AppPublisherURL=https://github.com/Liubomyr2006/Link-Graph
DefaultDirName={localappdata}\Programs\LinkGraph
DefaultGroupName=Link Graph
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
OutputDir=..\dist
OutputBaseFilename=LinkGraph-0.4.1-Setup-x64
Compression=lzma2
SolidCompression=yes
UninstallDisplayIcon={app}\LinkGraph.exe
WizardStyle=modern
[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "ukrainian"; MessagesFile: "compiler:Languages\Ukrainian.isl"
Name: "german"; MessagesFile: "compiler:Languages\German.isl"
Name: "french"; MessagesFile: "compiler:Languages\French.isl"
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "chinesesimplified"; MessagesFile: "ChineseSimplified.isl"
[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"
[Files]
Source: "..\dist\LinkGraph\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\Link Graph"; Filename: "{app}\LinkGraph.exe"
Name: "{autodesktop}\Link Graph"; Filename: "{app}\LinkGraph.exe"; Tasks: desktopicon
[Run]
Filename: "{app}\LinkGraph.exe"; Description: "{cm:LaunchProgram,Link Graph}"; Flags: nowait postinstall skipifsilent
