/* global indexedDB */
// Explicit fixtures for old-browser upgrades. Never used by production code.
export async function acknowledgeLegacy(page) {
  await page.getByRole('button', {name:'Open existing file',exact:true}).or(page.getByRole('button', {name:'Back to file choices',exact:true})).waitFor()
  const back = page.getByRole('button', {name:'Back to file choices', exact:true})
  if (await back.count()) await back.click()
}
export async function simulateLegacyJournal(page) {
  // Previous clients had no verified-file receipt. Preserve all actual raw slots.
  await page.evaluate(() => new Promise((resolve,reject) => {
    const request=indexedDB.open('filmmi',1)
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('documents','readwrite')
      tx.objectStore('documents').delete('verified-file:v1')
      tx.oncomplete=()=>{db.close();resolve()}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
  }))
  await page.reload()
  await page.getByRole('heading',{name:'Keep your previous copy'}).waitFor()
}
