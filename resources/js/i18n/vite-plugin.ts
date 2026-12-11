/**
 * Vite plugin: exposes Laravel's `lang/` directory as `virtual:ecom-lang`.
 *
 * - Every `lang/<locale>/<file>.php` becomes `catalog[locale][file]` (PHP is executed with the
 *   `php` CLI, the same requirement as Wayfinder), and `lang/<locale>.json` becomes `catalog[locale]['*']`.
 * - Dev server: editing/adding a lang file invalidates the module and reloads the page.
 * - Build: strings are inlined into the bundle. Nothing is generated on disk.
 *
 * Registered in vite.config.ts as `ecomLang()`.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { Plugin } from 'vite';

const VIRTUAL_ID = 'virtual:ecom-lang';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

const PHP_DUMP = `
$base = $argv[1];
$locales = explode(',', $argv[2]);
$exclude = array_filter(explode(',', $argv[3] ?? ''));
$out = new stdClass();
foreach ($locales as $locale) {
    $tree = [];
    foreach (glob($base.'/'.$locale.'/*.php') ?: [] as $file) {
        $name = basename($file, '.php');
        if (in_array($name, $exclude, true)) { continue; }
        $data = require $file;
        if (is_array($data)) { $tree[$name] = $data; }
    }
    $json = $base.'/'.$locale.'.json';
    if (is_file($json)) {
        $decoded = json_decode(file_get_contents($json), true);
        if (is_array($decoded)) { $tree['*'] = $decoded; }
    }
    $out->{$locale} = (object) $tree;
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
`;

export interface EcomLangOptions {
    /** Path to Laravel's lang directory (default: `<root>/lang`). */
    langPath?: string;
    locales?: string[];
    /** Files compiled server-side only (big and not needed in the browser). */
    exclude?: string[];
    phpBinary?: string;
}

export function ecomLang(options: EcomLangOptions = {}): Plugin {
    const locales = options.locales ?? ['bn', 'en'];
    const exclude = options.exclude ?? [
        'validation',
        'pagination',
        'passwords',
    ];
    const php = options.phpBinary ?? process.env.PHP_BINARY ?? 'php';
    let langPath = '';

    function compile(): string {
        try {
            return execFileSync(
                php,
                [
                    '-r',
                    PHP_DUMP,
                    langPath,
                    locales.join(','),
                    exclude.join(','),
                ],
                { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
            );
        } catch (error) {
            throw new Error(
                `[ecom-lang] could not compile ${langPath}: ${(error as Error).message}`,
            );
        }
    }

    return {
        name: 'ecom-lang',
        enforce: 'pre',
        configResolved(config) {
            langPath = options.langPath ?? path.resolve(config.root, 'lang');
        },
        resolveId(id) {
            return id === VIRTUAL_ID ? RESOLVED_ID : undefined;
        },
        load(id) {
            if (id !== RESOLVED_ID) {
                return undefined;
            }

            return `export default ${compile()};`;
        },
        configureServer(server) {
            server.watcher.add(langPath);

            const onChange = (file: string) => {
                if (!file.startsWith(langPath) || !/\.(php|json)$/.test(file)) {
                    return;
                }

                const mod = server.moduleGraph.getModuleById(RESOLVED_ID);

                if (mod) {
                    server.moduleGraph.invalidateModule(mod);
                }

                server.ws.send({ type: 'full-reload' });
            };

            server.watcher.on('change', onChange);
            server.watcher.on('add', onChange);
            server.watcher.on('unlink', onChange);
        },
    };
}
