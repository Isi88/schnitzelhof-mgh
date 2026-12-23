<?php
/**
 * Schnitzelhof – kleines Redaktionssystem (ohne Datenbank).
 * Speichert Änderungen in ../data/*.json. Alte Stände landen in ../data/_backup/.
 * Voraussetzung: PHP 8.0+, Schreibrechte auf den Ordner data/.
 */
declare(strict_types=1);

const DATA = __DIR__ . '/../data';
const BACKUP = DATA . '/_backup';
const FILES = ['site', 'speisekarte', 'getraenke'];
const GUARD = "<?php exit; ?>\n";   // Schutzzeile: Dateien mit dieser Zeile liefert der Webserver nie als Text aus

$cfgFile = __DIR__ . '/config.php';
$cfg = is_file($cfgFile) ? (require $cfgFile) : [];

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('sh_admin');
session_set_cookie_params(['lifetime' => 0, 'path' => rtrim(dirname($_SERVER['SCRIPT_NAME']), '/') . '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
session_start();
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('X-Robots-Tag: noindex, nofollow');

/* ---------- Hilfsfunktionen ---------- */
function out(array $d, int $code = 200): never { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $msg, int $code = 400): never { out(['ok' => false, 'error' => $msg], $code); }
function h(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function csrf_ok(): bool {
    $t = $_SERVER['HTTP_X_CSRF'] ?? ($_POST['csrf'] ?? '');
    return isset($_SESSION['csrf']) && is_string($t) && hash_equals($_SESSION['csrf'], $t);
}
function read_guarded(string $file): array {
    if (!is_file($file)) return [];
    $raw = file_get_contents($file);
    if (str_starts_with($raw, GUARD)) $raw = substr($raw, strlen(GUARD));
    $d = json_decode($raw, true);
    return is_array($d) ? $d : [];
}
function write_guarded(string $file, array $d): void {
    $tmp = $file . '.tmp' . bin2hex(random_bytes(4));
    if (file_put_contents($tmp, GUARD . json_encode($d, JSON_UNESCAPED_UNICODE)) === false) fail('Schreiben nicht möglich (Rechte?)', 500);
    rename($tmp, $file);
}
function client_key(): string { return hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . ($_SERVER['HTTP_USER_AGENT'] ?? '')); }

/* ---------- Bereinigung (nur bekannte Felder, saubere Typen) ---------- */
function s(mixed $v, int $max = 200): string {
    $v = is_scalar($v) ? (string)$v : '';
    $v = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v) ?? '');
    if (preg_match('/^.{0,' . $max . '}/us', $v, $m)) $v = $m[0];
    return rtrim($v);
}
function price(mixed $v, string $where): string {
    $v = str_replace([' ', '€'], '', s($v, 12));
    if ($v === '') return '';
    if (!preg_match('/^\d{1,4}([,.]\d{1,2})?$/', $v)) fail("Ungültiger Preis „{$v}“ bei {$where}. Beispiel: 12,40");
    return str_replace('.', ',', $v);
}
function arr(mixed $v): array { return is_array($v) ? array_values($v) : []; }
function url_ok(string $u): string {
    if ($u === '') return '';
    if (!preg_match('~^https://[^\s<>"\']+$~i', $u)) fail("Link „{$u}“ muss mit https:// beginnen.");
    return $u;
}
function hhmm(mixed $v, string $where): string {
    $v = s($v, 5);
    if ($v === '') return '';
    if (!preg_match('/^([01]?\d|2[0-3]):[0-5]\d$/', $v)) fail("Uhrzeit „{$v}“ bei {$where} ungültig. Beispiel: 17:30");
    return $v;
}

function clean_site(array $in): array {
    $a = is_array($in['adresse'] ?? null) ? $in['adresse'] : [];
    $tel = s($in['telefon'] ?? '', 30);
    $link = preg_replace('/[^\d+]/', '', s($in['telefonLink'] ?? '', 30)) ?? '';
    if ($link === '' && $tel !== '') {
        $d = preg_replace('/\D/', '', $tel) ?? '';
        $link = str_starts_with($d, '0') ? '+49' . substr($d, 1) : '+' . $d;
    }
    $email = s($in['email'] ?? '', 120);
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('E-Mail-Adresse ungültig.');
    $zeiten = [];
    foreach (arr($in['zeiten'] ?? []) as $z) {
        if (!is_array($z)) continue;
        $tage = s($z['tage'] ?? '', 60);
        if ($tage === '') continue;
        $wd = array_values(array_unique(array_filter(array_map('intval', arr($z['wochentage'] ?? [])), fn($x) => $x >= 0 && $x <= 6)));
        $row = ['tage' => $tage, 'zeit' => s($z['zeit'] ?? '', 40), 'wochentage' => $wd];
        if (!empty($z['ruhetag'])) $row['ruhetag'] = true;
        else {
            $von = hhmm($z['von'] ?? '', $tage); $bis = hhmm($z['bis'] ?? '', $tage);
            if ($von === '' || $bis === '') fail("Bitte „von“ und „bis“ für „{$tage}“ eintragen (oder Ruhetag anhaken).");
            $row['von'] = $von; $row['bis'] = $bis;
        }
        $zeiten[] = $row;
    }
    $h = is_array($in['hinweis'] ?? null) ? $in['hinweis'] : [];
    $m = is_array($in['monatsschnitzel'] ?? null) ? $in['monatsschnitzel'] : [];
    $p = is_array($in['plaetze'] ?? null) ? $in['plaetze'] : [];
    $sp = [];
    foreach (arr($in['sprueche'] ?? []) as $x) { $x = s($x, 160); if ($x !== '') $sp[] = $x; }
    return [
        'name' => s($in['name'] ?? '', 80) ?: 'Schnitzelhof',
        'claim' => s($in['claim'] ?? '', 80),
        'untertitel' => s($in['untertitel'] ?? '', 240),
        'adresse' => ['strasse' => s($a['strasse'] ?? '', 80), 'plz' => s($a['plz'] ?? '', 10), 'ort' => s($a['ort'] ?? '', 60)],
        'telefon' => $tel, 'telefonLink' => $link, 'email' => $email,
        'whatsapp' => preg_replace('/[^\d+]/', '', s($in['whatsapp'] ?? '', 30)) ?? '',
        'instagram' => url_ok(s($in['instagram'] ?? '', 200)), 'facebook' => url_ok(s($in['facebook'] ?? '', 200)),
        'plaetze' => ['innen' => max(0, min(9999, (int)($p['innen'] ?? 0))), 'nebenzimmer' => max(0, min(9999, (int)($p['nebenzimmer'] ?? 0))), 'biergarten' => max(0, min(9999, (int)($p['biergarten'] ?? 0)))],
        'zeiten' => $zeiten, 'zeitenHinweis' => s($in['zeitenHinweis'] ?? '', 200),
        'hinweis' => ['aktiv' => !empty($h['aktiv']), 'titel' => s($h['titel'] ?? '', 80), 'text' => s($h['text'] ?? '', 300)],
        'monatsschnitzel' => ['aktiv' => !empty($m['aktiv']), 'monat' => s($m['monat'] ?? '', 40), 'name' => s($m['name'] ?? '', 100),
            'beschreibung' => s($m['beschreibung'] ?? '', 300), 'preis' => price($m['preis'] ?? '', 'Monatsschnitzel'), 'hinweis' => s($m['hinweis'] ?? '', 120)],
        'sprueche' => array_slice($sp, 0, 200),
    ];
}

function clean_menu(array $in): array {
    $tabs = [];
    foreach (arr($in['tabs'] ?? []) as $t) {
        if (!is_array($t)) continue;
        $id = strtolower(preg_replace('/[^a-z0-9_-]/i', '', s($t['id'] ?? '', 30)) ?? '');
        if ($id === '') fail('Ein Kartenbereich hat keine Kennung.');
        $kats = [];
        foreach (arr($t['kategorien'] ?? []) as $k) {
            if (!is_array($k)) continue;
            $ger = [];
            foreach (arr($k['gerichte'] ?? []) as $g) {
                if (!is_array($g)) continue;
                $name = s($g['name'] ?? '', 100);
                if ($name === '') continue;
                $row = ['name' => $name];
                foreach (['kicker' => 60, 'text' => 300, 'zusatz' => 40] as $key => $max) { $v = s($g[$key] ?? '', $max); if ($v !== '') $row[$key] = $v; }
                $row['preis'] = price($g['preis'] ?? '', $name);
                $tags = array_values(array_unique(array_filter(array_map(fn($x) => strtolower(preg_replace('/[^a-z]/i', '', s($x, 20)) ?? ''), arr($g['tags'] ?? [])))));
                if ($tags) $row['tags'] = $tags;
                $ex = [];
                foreach (arr($g['extras'] ?? []) as $e) {
                    if (!is_array($e)) continue;
                    $et = s($e['text'] ?? '', 120);
                    if ($et !== '') $ex[] = ['text' => $et, 'preis' => price($e['preis'] ?? '', $name)];
                }
                if ($ex) { $row['extras'] = $ex; $et = s($g['extrasTitel'] ?? '', 60); if ($et !== '') $row['extrasTitel'] = $et; }
                $ger[] = $row;
            }
            $kat = ['titel' => s($k['titel'] ?? '', 80)];
            $intro = s($k['intro'] ?? '', 300); if ($intro !== '') $kat['intro'] = $intro;
            if (!empty($k['filter'])) $kat['filter'] = true;
            $kat['gerichte'] = $ger;
            $hw = array_values(array_filter(array_map(fn($x) => s($x, 160), arr($k['hinweise'] ?? []))));
            if ($hw) $kat['hinweise'] = $hw;
            $kats[] = $kat;
        }
        $tabs[] = ['id' => $id, 'titel' => s($t['titel'] ?? '', 40) ?: $id, 'kategorien' => $kats];
    }
    if (!$tabs) fail('Die Karte darf nicht leer sein.');
    return ['stand' => s($in['stand'] ?? '', 20), 'hinweis' => s($in['hinweis'] ?? '', 500), 'tabs' => $tabs];
}

function clean_drinks(array $in): array {
    $groups = [];
    foreach (arr($in['gruppen'] ?? []) as $g) {
        if (!is_array($g)) continue;
        $titel = s($g['titel'] ?? '', 80);
        $zeilen = [];
        foreach (arr($g['zeilen'] ?? []) as $z) {
            if (!is_array($z)) continue;
            $name = s($z['name'] ?? '', 120);
            if ($name === '') continue;
            $row = ['name' => $name];
            $tx = s($z['text'] ?? '', 300); if ($tx !== '') $row['text'] = $tx;
            $pr = [];
            foreach (arr($z['preise'] ?? []) as $p) {
                if (!is_array($p)) continue;
                $v = price($p[1] ?? '', $name);
                if ($v === '') continue;
                $pr[] = [s($p[0] ?? '', 20), $v];
            }
            if (!$pr) fail("„{$name}“ braucht mindestens einen Preis.");
            $row['preise'] = $pr;
            $zeilen[] = $row;
        }
        if ($titel === '' && !$zeilen) continue;
        $groups[] = ['titel' => $titel ?: 'Getränke', 'zeilen' => $zeilen];
    }
    return ['titel' => s($in['titel'] ?? '', 80) ?: 'Durst geht gar nicht!', 'gruppen' => $groups];
}

/* ---------- Speichern mit Sicherung ---------- */
function backup_list(string $name): array {
    $l = glob(BACKUP . "/{$name}-*.php") ?: [];
    rsort($l);
    return $l;
}
function save_data(string $name, array $d): int {
    if (!is_dir(DATA) || !is_writable(DATA)) fail('Der Ordner data/ ist nicht beschreibbar. Bitte Schreibrechte setzen.', 500);
    $file = DATA . "/{$name}.json";
    if (!is_dir(BACKUP) && !mkdir(BACKUP, 0750, true) && !is_dir(BACKUP)) fail('Sicherungsordner konnte nicht angelegt werden.', 500);
    if (is_file($file)) {
        write_guarded(BACKUP . '/' . $name . '-' . date('Ymd-His') . '.php', json_decode((string)file_get_contents($file), true) ?: []);
        foreach (array_slice(backup_list($name), 40) as $old) @unlink($old);
    }
    $tmp = $file . '.tmp' . bin2hex(random_bytes(4));
    if (file_put_contents($tmp, json_encode($d, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n", LOCK_EX) === false) fail('Schreiben nicht möglich.', 500);
    rename($tmp, $file);
    clearstatcache(true, $file);
    return (int)filemtime($file);
}

/* ---------- Routen ---------- */
$action = $_GET['action'] ?? '';
$authed = !empty($_SESSION['auth']);

if ($action === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $stateFile = __DIR__ . '/_state.php';
    $state = read_guarded($stateFile);
    $key = client_key();
    $now = time();
    $rec = $state[$key] ?? ['n' => 0, 't' => 0];
    if ($rec['n'] >= 5 && $now - $rec['t'] < 900) { $_SESSION['flash'] = 'Zu viele Versuche. Bitte in 15 Minuten erneut probieren.'; header('Location: ./'); exit; }
    usleep(400000);
    $ok = csrf_ok() && !empty($cfg['password_hash']) && password_verify((string)($_POST['password'] ?? ''), $cfg['password_hash']);
    if ($ok) {
        unset($state[$key]);
        write_guarded($stateFile, array_filter($state, fn($r) => $now - ($r['t'] ?? 0) < 900));
        session_regenerate_id(true);
        $_SESSION['auth'] = true;
        $_SESSION['csrf'] = bin2hex(random_bytes(16));
    } else {
        $state[$key] = ['n' => ($now - $rec['t'] < 900 ? $rec['n'] : 0) + 1, 't' => $now];
        write_guarded($stateFile, $state);
        $_SESSION['flash'] = 'Passwort falsch.';
    }
    header('Location: ./');
    exit;
}

if ($action === 'logout' && $_SERVER['REQUEST_METHOD'] === 'POST' && $authed && csrf_ok()) {
    $_SESSION = [];
    session_destroy();
    header('Location: ./');
    exit;
}

if ($action !== '' && $action !== 'login' && $action !== 'logout') {
    if (!$authed) fail('Bitte neu anmelden.', 401);
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !csrf_ok()) fail('Sitzung abgelaufen. Seite neu laden.', 403);

    if ($action === 'load') {
        $r = ['ok' => true];
        foreach (FILES as $f) {
            $p = DATA . "/{$f}.json";
            $r[$f] = is_file($p) ? json_decode((string)file_get_contents($p), true) : new stdClass();
            $r['mtime'][$f] = is_file($p) ? (int)filemtime($p) : 0;
        }
        out($r);
    }
    $body = json_decode((string)file_get_contents('php://input', false, null, 0, 1048576), true);
    if (!is_array($body)) fail('Ungültige Anfrage.');

    if ($action === 'save') {
        $f = (string)($body['file'] ?? '');
        if (!in_array($f, FILES, true) || !is_array($body['data'] ?? null)) fail('Ungültige Anfrage.');
        $p = DATA . "/{$f}.json";
        if (is_file($p) && empty($body['force']) && (int)($body['mtime'] ?? 0) !== (int)filemtime($p)) {
            out(['ok' => false, 'conflict' => true, 'error' => 'Die Datei wurde zwischenzeitlich geändert (z. B. von jemand anderem).'], 409);
        }
        $clean = match ($f) { 'site' => clean_site($body['data']), 'speisekarte' => clean_menu($body['data']), 'getraenke' => clean_drinks($body['data']) };
        $m = save_data($f, $clean);
        out(['ok' => true, 'mtime' => $m, 'data' => $clean]);
    }

    if ($action === 'backups') {
        $f = (string)($body['file'] ?? '');
        if (!in_array($f, FILES, true)) fail('Ungültige Anfrage.');
        $l = array_map(fn($x) => basename($x, '.php'), backup_list($f));
        out(['ok' => true, 'list' => array_slice($l, 0, 15)]);
    }

    if ($action === 'restore') {
        $f = (string)($body['file'] ?? '');
        $n = basename((string)($body['name'] ?? ''));
        if (!in_array($f, FILES, true) || !preg_match('/^' . $f . '-\d{8}-\d{6}$/', $n)) fail('Ungültige Anfrage.');
        $d = read_guarded(BACKUP . "/{$n}.php");
        if (!$d) fail('Sicherung nicht gefunden.', 404);
        $m = save_data($f, $d);
        out(['ok' => true, 'mtime' => $m, 'data' => $d]);
    }

    if ($action === 'password') {
        $cur = (string)($body['current'] ?? ''); $new = (string)($body['new'] ?? '');
        if (empty($cfg['password_hash']) || !password_verify($cur, $cfg['password_hash'])) fail('Aktuelles Passwort stimmt nicht.');
        if (strlen($new) < 10) fail('Das neue Passwort braucht mindestens 10 Zeichen.');
        $code = "<?php\n// Zugangsdaten für /admin – nicht weitergeben.\nreturn " . var_export(['password_hash' => password_hash($new, PASSWORD_DEFAULT)], true) . ";\n";
        if (file_put_contents(__DIR__ . '/config.php', $code, LOCK_EX) === false) fail('config.php ist nicht beschreibbar.', 500);
        out(['ok' => true]);
    }
    fail('Unbekannte Aktion.', 404);
}

/* ---------- Seite ---------- */
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
$flash = $_SESSION['flash'] ?? ''; unset($_SESSION['flash']);
?><!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="csrf" content="<?= h($_SESSION['csrf']) ?>">
<title>Redaktion – Schnitzelhof</title>
<script src="../assets/js/theme.js"></script>
<link rel="stylesheet" href="../assets/css/style.css">
<link rel="stylesheet" href="admin.css">
</head>
<body class="adm">
<?php if (!$authed): ?>
<main class="login">
  <form method="post" action="?action=login" class="tile">
    <img src="../assets/img/logo.webp" width="64" height="72" alt="">
    <h1>Redaktion</h1>
    <?php if ($flash): ?><p class="form-err" role="alert"><?= h($flash) ?></p><?php endif; ?>
    <?php if (empty($cfg['password_hash'])): ?><p class="form-err">Es ist noch kein Passwort eingerichtet (admin/config.php fehlt).</p><?php endif; ?>
    <input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>">
    <label>Passwort<input type="password" name="password" autocomplete="current-password" required autofocus></label>
    <button class="btn btn-primary" type="submit">Anmelden</button>
    <p class="fine"><a href="../">← zur Webseite</a></p>
  </form>
</main>
<?php else: ?>
<header class="top"><div class="wrap top-in">
  <a class="brand" href="../" target="_blank" rel="noopener"><img src="../assets/img/logo.webp" width="42" height="47" alt=""><span>Redaktion<small>Schnitzelhof</small></span></a>
  <div class="top-actions">
    <span id="dirty" class="dirty" hidden>Ungespeicherte Änderungen</span>
    <a class="btn btn-ghost btn-sm" href="../" target="_blank" rel="noopener">Webseite ansehen</a>
    <form method="post" action="?action=logout"><input type="hidden" name="csrf" value="<?= h($_SESSION['csrf']) ?>"><button class="btn btn-ghost btn-sm" type="submit">Abmelden</button></form>
  </div>
</div></header>
<main class="wrap adm-main">
  <div class="tabs" role="tablist" id="admTabs"></div>
  <div id="app" aria-live="polite"><p class="muted">Lädt …</p></div>
</main>
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
<script src="admin.js"></script>
<?php endif; ?>
</body>
</html>
