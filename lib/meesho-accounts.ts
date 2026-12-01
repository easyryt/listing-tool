const accountsKey = "listing-meesho-accounts";
const legacyPanelKey = "listing-meesho-panel";
const accountsChanged = "listing-meesho-accounts-changed";
const supplierOrigin = "https://supplier.meesho.com";

export type MeeshoAccount = { sellerId: string; name: string };
type MeeshoAccounts = { accounts: MeeshoAccount[]; selectedId: string };
const empty: MeeshoAccounts = { accounts: [], selectedId: "" };

export function meeshoUploadPage(sellerId: string) {
  return supplierOrigin + "/panel/v3/new/cataloging/" + sellerId + "/images-bulk-upload";
}

export function meeshoSellerId(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.origin !== supplierOrigin || url.username || url.password || url.search || url.hash) return "";
    const match = url.pathname.match(/^\/panel\/v3\/new\/(?:growth\/([\w-]+)\/home|cataloging\/([\w-]+)\/images-bulk-upload)\/?$/);
    return match?.[1] || match?.[2] || "";
  } catch {
    return "";
  }
}

export function getMeeshoAccountsSnapshot() {
  try {
    const saved = localStorage.getItem(accountsKey);
    if (saved !== null) return saved;
    const sellerId = meeshoSellerId(localStorage.getItem(legacyPanelKey) || "");
    return sellerId ? JSON.stringify({ accounts: [{ sellerId, name: "Seller " + sellerId }], selectedId: sellerId }) : "";
  } catch {
    return "";
  }
}

export function parseMeeshoAccounts(snapshot: string): MeeshoAccounts {
  if (!snapshot) return empty;
  try {
    const saved = JSON.parse(snapshot);
    const accounts: MeeshoAccount[] = (Array.isArray(saved.accounts) ? saved.accounts : []).filter((entry: MeeshoAccount) =>
      entry && typeof entry.name === "string" && entry.name.trim() &&
      typeof entry.sellerId === "string" && /^[\w-]+$/.test(entry.sellerId)
    );
    return { accounts, selectedId: typeof saved.selectedId === "string" ? saved.selectedId : "" };
  } catch {
    return empty;
  }
}

export function getSelectedMeeshoUploadPage() {
  const { accounts, selectedId } = parseMeeshoAccounts(getMeeshoAccountsSnapshot());
  if (!selectedId) return "";
  const account = accounts.find(entry => entry.sellerId === selectedId);
  if (!account) throw new Error("Choose an available Meesho account in the header.");
  return meeshoUploadPage(account.sellerId);
}

export function subscribeMeeshoAccounts(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === accountsKey || event.key === legacyPanelKey || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(accountsChanged, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(accountsChanged, listener);
  };
}

function writeMeeshoAccounts(state: MeeshoAccounts) {
  try {
    localStorage.setItem(accountsKey, JSON.stringify(state));
  } catch {
    throw new Error("Settings could not be saved. Allow this site to store data in your browser and retry.");
  }
  window.dispatchEvent(new Event(accountsChanged));
}

export function selectMeeshoAccount(sellerId: string) {
  const current = parseMeeshoAccounts(getMeeshoAccountsSnapshot());
  if (sellerId && !current.accounts.some(account => account.sellerId === sellerId)) {
    throw new Error("That account is no longer saved. Choose another account.");
  }
  writeMeeshoAccounts({ ...current, selectedId: sellerId });
}

export function saveMeeshoAccount(name: string, sellerUrl: string, editingId: string) {
  const accountName = name.trim();
  if (!accountName || accountName.length > 60) throw new Error("Enter an account name up to 60 characters.");
  const sellerId = meeshoSellerId(sellerUrl);
  if (!sellerId) throw new Error("Paste the HTTPS URL of your Meesho seller dashboard or Image Bulk Upload page.");
  const current = parseMeeshoAccounts(getMeeshoAccountsSnapshot());
  if (editingId && !current.accounts.some(account => account.sellerId === editingId)) {
    throw new Error("This account was removed. Cancel editing to add it again.");
  }
  if (sellerId !== editingId && current.accounts.some(account => account.sellerId === sellerId)) {
    throw new Error("This seller is already saved. Edit its existing account to change the name.");
  }
  const account = { name: accountName, sellerId };
  const accounts = editingId
    ? current.accounts.map(entry => entry.sellerId === editingId ? account : entry)
    : [...current.accounts, account];
  const selectedId = editingId && current.selectedId === editingId ? sellerId : current.selectedId;
  writeMeeshoAccounts({ accounts, selectedId });
}

export function removeMeeshoAccount(sellerId: string) {
  const current = parseMeeshoAccounts(getMeeshoAccountsSnapshot());
  writeMeeshoAccounts({
    accounts: current.accounts.filter(account => account.sellerId !== sellerId),
    selectedId: current.selectedId === sellerId ? "" : current.selectedId,
  });
}
