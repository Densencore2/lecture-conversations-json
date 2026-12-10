# Copie le paquet dans un coffre Obsidian explicitement choisi.
[CmdletBinding(SupportsShouldProcess=$true)]
param(
    [Parameter(Mandatory=$true)]
    [string] $Coffre
)
$ErrorActionPreference = 'Stop'
function Resolve-CoffreObsidian {
    param([string] $Valeur)

    $Valeur = $Valeur.Trim()
    if ([string]::IsNullOrWhiteSpace($Valeur)) {
        throw 'Indique le nom ou le chemin du coffre.'
    }
    if (Test-Path -LiteralPath $Valeur -PathType Container) {
        return (Resolve-Path -LiteralPath $Valeur).ProviderPath
    }
    if ([IO.Path]::IsPathRooted($Valeur) -or $Valeur -match '[/\\]') {
        throw "Le chemin du coffre '$Valeur' est introuvable."
    }

    $Registre = Join-Path $env:APPDATA 'obsidian\obsidian.json'
    if (!(Test-Path -LiteralPath $Registre -PathType Leaf)) {
        throw "Le registre local d’Obsidian est introuvable. Indique le chemin complet du coffre."
    }
    $Configuration = Get-Content -LiteralPath $Registre -Raw | ConvertFrom-Json -AsHashtable
    $Chemins = @(
        foreach ($Entree in $Configuration['vaults'].Values) {
            $Chemin = [string] $Entree['path']
            if ($Chemin -and [IO.Path]::GetFileName([IO.Path]::TrimEndingDirectorySeparator($Chemin)) -ieq $Valeur) {
                $Chemin
            }
        }
    ) | Sort-Object -Unique

    if (@($Chemins).Count -eq 0) {
        throw "Aucun coffre Obsidian enregistré sous le nom '$Valeur'. Indique son chemin complet."
    }
    if (@($Chemins).Count -gt 1) {
        throw "Plusieurs coffres s’appellent '$Valeur'. Choisis un chemin complet parmi : $($Chemins -join ', ')."
    }
    $Chemin = @($Chemins)[0]
    if (!(Test-Path -LiteralPath $Chemin -PathType Container)) {
        throw "Le coffre '$Valeur' est enregistré sous '$Chemin', mais ce dossier est introuvable."
    }
    return (Resolve-Path -LiteralPath $Chemin).ProviderPath
}

$Root = Resolve-CoffreObsidian -Valeur $Coffre
if (!(Test-Path -LiteralPath (Join-Path $Root '.obsidian') -PathType Container)) {
    throw 'Ce dossier doit contenir la configuration .obsidian du coffre.'
}
$Source = Join-Path $PSScriptRoot 'lecture-conversations-json'
$Plugins = Join-Path $Root '.obsidian\plugins'
$Destination = Join-Path $Plugins 'lecture-conversations-json'
$Fichiers = @('main.js', 'manifest.json', 'styles.css', 'LICENCES.txt')
if (Test-Path -LiteralPath $Destination) {
    foreach ($Nom in $Fichiers) {
        $Copie = Join-Path $Destination $Nom
        if (!(Test-Path -LiteralPath $Copie -PathType Leaf) -or
            (Get-FileHash -LiteralPath $Copie).Hash -ne (Get-FileHash -LiteralPath (Join-Path $Source $Nom)).Hash) {
            throw "Une autre installation occupe déjà '$Destination'."
        }
    }
    Get-Item -LiteralPath $Destination
    return
}
if ($PSCmdlet.ShouldProcess($Destination,'Copier le plugin Obsidian')) {
    if (!(Test-Path -LiteralPath $Plugins)) {
        New-Item -ItemType Directory -Path $Plugins | Out-Null
    }
    $Stage = Join-Path $Plugins ('.lecteur-json-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $Stage | Out-Null
    try {
        foreach ($Name in $Fichiers) {
            Copy-Item -LiteralPath (Join-Path $Source $Name) -Destination (Join-Path $Stage $Name)
        }
        [IO.Directory]::Move($Stage, $Destination)
    } catch {
        foreach ($Name in $Fichiers) {
            Remove-Item -LiteralPath (Join-Path $Stage $Name) -ErrorAction SilentlyContinue
        }
        Remove-Item -LiteralPath $Stage -ErrorAction SilentlyContinue
        throw
    }
    Get-Item -LiteralPath $Destination
}
