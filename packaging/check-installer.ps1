param(
    [Parameter(Mandatory)][string]$Path,
    [switch]$RequireSignature
)
$ErrorActionPreference = 'Stop'
$installer = Get-Item -LiteralPath $Path
[xml]$config = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'signpath-installer.xml') -Raw
$rule = $config.'artifact-configuration'.'zip-file'.'pe-file'
$product = $installer.VersionInfo.ProductName.TrimEnd([char]' ')
$version = $installer.VersionInfo.ProductVersion.TrimEnd([char]' ')
if ($installer.Name -cne $rule.path -or
    $product -cne 'Link Graph' -or $product -cne $rule.'authenticode-sign'.description -or
    $version -cne $rule.'product-version') {
    throw "Unexpected installer metadata: '$($installer.Name)', '$product', '$version'"
}
Write-Output "Installer metadata verified: $product $version"
$signature = Get-AuthenticodeSignature -LiteralPath $installer.FullName
if (!$RequireSignature) {
    if ($signature.Status -ne 'NotSigned') { throw 'Expected an unsigned installer as input' }
    return
}
if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or
    !$signature.SignerCertificate -or !$signature.TimeStamperCertificate) {
    throw 'Missing or invalid Authenticode signature or timestamp'
}
$publisher = $signature.SignerCertificate.GetNameInfo([System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)
if ($publisher -cne 'SignPath Foundation') { throw "Unexpected publisher: $publisher" }
Write-Output "Verified Authenticode signature from $publisher"
