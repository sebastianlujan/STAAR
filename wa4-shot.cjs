const { chromium } = require('/Users/glitch/.npm/_npx/360550e4913b8759/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('http://localhost:4140/app/b/0x0000000000000000000000000000000000000b01'); await p.waitForTimeout(3000);
  for (const tab of ['Mint', 'Redeem']) {
    await p.getByRole('button', { name: tab, exact: true }).first().click(); await p.waitForTimeout(1200);
    await p.screenshot({ path: `${process.argv[2]}/${tab}.png` });
  }
  await b.close();
})();
