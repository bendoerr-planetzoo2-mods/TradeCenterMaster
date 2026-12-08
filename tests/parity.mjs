// Parity with a reference checkout (plan 3.10). The variable unset: the test is skipped with a
// counted line. Set to a path that isn't the checkout, or to one at another commit: it fails.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// envName: 'GENELENS' or 'PZ2QOL'. jsDir: the reference's page code within the checkout.
// commit: the pinned commit. count: how many cases the test compares.
export function parity(envName, jsDir, commit, count) {
    const root = process.env[envName];
    const dir = root && path.join(root, ...jsDir.split('/'));
    return {
        skip: !root && `parity: SKIPPED (${envName} not set), 0 of ${count} compared`,
        // checks the checkout and its commit; returns the commit it is at
        check(assert) {
            assert.ok(existsSync(dir), `${envName}=${root} is not the reference checkout (no ${jsDir})`);
            const head = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
            assert.ok(head.startsWith(commit), `${envName} is at ${head.slice(0, 7)}, not ${commit}`);
            return head.slice(0, 7);
        },
        load: file => import(pathToFileURL(path.join(dir, file)).href),
    };
}
