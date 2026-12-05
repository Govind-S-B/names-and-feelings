// Give each browser test its own profile; a fresh browser context alone no longer isolates server data.
export async function isolatedProfile(page) {
  await page.evaluate(async () => {
    const response = await fetch('/api/profiles', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Browser test '+crypto.randomUUID().slice(0,8)})});
    if(!response.ok)throw new Error('Browser tests require the SQLite app server.');
    await bne.selectProfile((await response.json()).id);
  });
}
