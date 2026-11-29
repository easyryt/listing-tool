/* Fixed Meesho Image Bulk Upload boundaries and exact-row link capture. */
(() => {
  const supplierOrigin='https://supplier.meesho.com';
  const supplierEntryPage=`${supplierOrigin}/panel/v3/new/cataloging/motiw/images-bulk-upload`;
  function isUpload(value){try{const u=new URL(value);return u.origin==='https://supplier.meesho.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/panel\/v3\/new\/cataloging\/[a-zA-Z0-9_-]+\/images-bulk-upload$/.test(u.pathname);}catch{return false;}}
  async function findUploadTab(chrome,{tabId,sourceUrl}){
    if(!Number.isInteger(tabId)||!isUpload(sourceUrl))return null;
    try{
      const tab=await chrome.tabs.get(tabId);
      return tab.url===sourceUrl&&(!tab.pendingUrl||tab.pendingUrl===sourceUrl)?tab:null;
    }catch{return null;}
  }
  function uploadScriptTarget({tabId,documentId}){
    return documentId?{tabId,documentIds:[documentId]}:{tabId};
  }
  async function findRecoveryTab(chrome,job){
    const tab=await findUploadTab(chrome,job);
    if(!tab||!job.documentId)return tab;
    try{
      const [page]=await chrome.scripting.executeScript({
        target:{tabId:job.tabId},func:expectedUrl=>location.href===expectedUrl,args:[job.sourceUrl],
      });
      return page?.result===true&&page.documentId===job.documentId?tab:null;
    }catch{return null;}
  }
  function sellerUploadPage(value){
    try{
      const url=new URL(value);
      if(isUpload(url.href))return url.href;
      if(url.origin!==supplierOrigin||url.username||url.password)return null;
      const seller=url.pathname.match(/^\/panel\/v3\/new\/growth\/([\w-]+)\/home$/)?.[1]
        ?? url.pathname.match(/^\/panel\/v3\/new\/fulfillment\/([\w-]+)\/claims$/)?.[1];
      return seller?`${supplierOrigin}/panel/v3/new/cataloging/${seller}/images-bulk-upload`:null;
    }catch{return null;}
  }
  function settledSellerPage(tab){
    return !tab.pendingUrl||tab.pendingUrl===tab.url?sellerUploadPage(tab.url):null;
  }
  async function discoverSellerPage(chrome){
    const opened=await chrome.tabs.create({url:supplierEntryPage,active:false});
    const expires=Date.now()+8000;
    while(Date.now()<expires){
      const tab=await chrome.tabs.get(opened.id);
      if(tab.status==='complete'){
        const sourceUrl=settledSellerPage(tab);
        if(sourceUrl){
          let ready=!isUpload(tab.url);
          if(!ready){
            try{
              const [response]=await chrome.scripting.executeScript({
                target:{tabId:opened.id},
                func:expectedUrl=>location.href===expectedUrl&&!!document.querySelector('input#imageBulkUploadGetFile[type="file"]:enabled'),
                args:[sourceUrl],
              });
              ready=response?.result===true;
            }catch{ /* The supplier page may be redirecting. */ }
          }
          if(ready){
            await chrome.tabs.remove(opened.id).catch(()=>{});
            return sourceUrl;
          }
        }
      }
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    await chrome.tabs.update(opened.id,{active:true});
    throw new Error('Sign in to Meesho in the tab that opened, then select the image again.');
  }
  async function resolveSellerPage(chrome,configured){
    if(configured!==undefined&&configured!==''){
      if(!isUpload(configured))throw new Error('Use your Meesho Image Bulk Upload page URL.');
      return new URL(configured).href;
    }
    const tabs=await chrome.tabs.query({url:`${supplierOrigin}/*`});
    const pages=new Set(tabs.map(settledSellerPage).filter(Boolean));
    if(pages.size>1)throw new Error('More than one Meesho seller page is open. Save the correct Image Bulk Upload URL in upload settings.');
    return pages.values().next().value ?? discoverSellerPage(chrome);
  }
  function validImageFilename(name,type){
    if(typeof name!=='string'||/[\x00-\x1f\x7f\\/]/.test(name))return false;
    return type==='image/png'?/\.png$/i.test(name):type==='image/jpeg'&&/\.jpe?g$/i.test(name);
  }
  function parsedImageLink(value){
    try{
      const url=new URL(value);
      if(url.origin!=='https://upload.meeshosupplyassets.com'||url.username||url.password||url.search||url.hash)return null;
      const match=url.pathname.match(/^\/cataloging\/\d+\/([^/]+)$/);
      if(!match)return null;
      const filename=decodeURIComponent(match[1]);
      if(!validImageFilename(filename,'image/png')&&!validImageFilename(filename,'image/jpeg'))return null;
      return {url:url.href,filename};
    }catch{return null;}
  }
  function imageLink(value){return parsedImageLink(value)?.url??null;}
  function uniqueName(type,iso,id){if(!['image/png','image/jpeg'].includes(type))throw new Error('Meesho accepts PNG or JPG images.');return 'browser-ai-meesho-test-'+iso.replace(/\D/g,'').slice(0,14)+'-'+id.slice(0,8)+(type==='image/png'?'.png':'.jpg');}
  function uploadedImageRows(doc){
    return [...doc.querySelectorAll('table[aria-label="Uploaded image links"] tbody tr')]
      .filter(row=>row.getClientRects().length)
      .map(row=>[...row.querySelectorAll('td')]);
  }
  function linksInCells(cells){
    return cells.map(cell=>parsedImageLink(cell.innerText.trim())).filter(Boolean);
  }
  function uploadedImageLinks(doc){
    return [...new Set(uploadedImageRows(doc).flatMap(linksInCells).map(link=>link.url))];
  }
  function findUploadedFile(doc,filename,previousLinks=[]){
    const title=filename.trim();
    const rows=uploadedImageRows(doc)
      .filter(cells=>cells.some(cell=>cell.textContent?.trim()===title||cell.innerText.trim()===title))
      .map(cells=>linksInCells(cells).filter(link=>!previousLinks.includes(link.url)))
      .filter(links=>links.length);
    if(rows.length>1)throw new Error('Multiple Meesho rows match this image. No link was selected.');
    if(!rows.length)return null;
    if(rows[0].length!==1)return null;
    const [{url,filename:uploadedName}]=rows[0];
    // Meesho can remove spaces from the URL while keeping the original title.
    if(uploadedName!==filename&&uploadedName!==filename.replaceAll(' ',''))throw new Error('Meesho returned a link for a different image.');
    return{url};
  }
  globalThis.BrowserTestMeesho={isUpload,findUploadTab,findRecoveryTab,uploadScriptTarget,resolveSellerPage,imageLink,validImageFilename,uniqueName,uploadedImageLinks,findUploadedFile};
})();
