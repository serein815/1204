import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  getFirestore,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const defaultCategories = [
  ["expense-food", "expense", "餐飲"],
  ["expense-transport", "expense", "交通"],
  ["expense-study", "expense", "學習"],
  ["expense-entertainment", "expense", "娛樂"],
  ["expense-living", "expense", "生活"],
  ["income-allowance", "income", "零用錢"],
  ["income-work", "income", "打工"],
  ["income-scholarship", "income", "獎學金"],
];

const userPath = (uid, ...segments) => ["users", uid, ...segments];
const categoriesRef = (uid) => collection(db, ...userPath(uid, "categories"));
const transactionsRef = (uid) => collection(db, ...userPath(uid, "transactions"));
const transactionRef = (uid, id) => doc(db, ...userPath(uid, "transactions", id));
const receiptRef = (uid, id) => doc(db, ...userPath(uid, "transactions", id, "attachments", "receipt"));

export async function signIn() {
  return signInWithPopup(auth, googleProvider);
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function signOutUser() {
  return signOut(auth);
}

export async function ensureDefaultCategories(uid) {
  await Promise.all(defaultCategories.map(async ([id, type, name]) => {
    const ref = doc(db, ...userPath(uid, "categories", id));
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, { name, type, isDefault: true, active: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  }));
}

export function listenCategories(uid, onData, onError) {
  return onSnapshot(query(categoriesRef(uid), orderBy("name")), (snapshot) => {
    onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
  }, onError);
}

export function listenTransactions(uid, startDate, endDate, onData, onError) {
  const q = query(
    transactionsRef(uid),
    where("transactionDate", ">=", startDate),
    where("transactionDate", "<=", endDate),
    orderBy("transactionDate", "desc"),
  );
  return onSnapshot(q, (snapshot) => {
    onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
  }, onError);
}

export async function getTransaction(uid, id) {
  const snapshot = await getDoc(transactionRef(uid, id));
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function getReceipt(uid, id) {
  const snapshot = await getDoc(receiptRef(uid, id));
  return snapshot.exists() ? snapshot.data() : null;
}

export async function saveTransaction(uid, data, id = null, photo = null, removePhoto = false) {
  const ref = id ? transactionRef(uid, id) : doc(transactionsRef(uid));
  const previous = id ? await getDoc(ref) : null;
  const existingReceipt = id ? await getDoc(receiptRef(uid, id)) : null;
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.set(ref, {
    type: data.type,
    amountTwd: data.amountTwd,
    categoryId: data.categoryId,
    transactionDate: data.transactionDate,
    description: data.description,
    createdAt: previous?.exists() ? previous.data().createdAt : now,
    updatedAt: now,
  });

  const imageRef = receiptRef(uid, ref.id);
  if (photo) {
    batch.set(imageRef, {
      contentType: photo.contentType,
      encoding: "base64",
      dataBase64: photo.dataBase64,
      compressedBytes: photo.compressedBytes,
      createdAt: existingReceipt?.exists() ? existingReceipt.data().createdAt : now,
      updatedAt: now,
    });
  } else if (removePhoto && existingReceipt?.exists()) {
    batch.delete(imageRef);
  }
  await batch.commit();
  return ref.id;
}

export async function deleteTransaction(uid, id) {
  const batch = writeBatch(db);
  const image = await getDoc(receiptRef(uid, id));
  if (image.exists()) batch.delete(receiptRef(uid, id));
  batch.delete(transactionRef(uid, id));
  await batch.commit();
}

export async function saveCategory(uid, { id, name, type }) {
  if (id) {
    const ref = doc(db, ...userPath(uid, "categories", id));
    await setDoc(ref, { name, type, updatedAt: serverTimestamp() }, { merge: true });
    return id;
  }
  const ref = doc(categoriesRef(uid));
  await setDoc(ref, { name, type, isDefault: false, active: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return ref.id;
}

export async function removeCategory(uid, categoryId) {
  const category = await getDoc(doc(db, ...userPath(uid, "categories", categoryId)));
  if (!category.exists() || category.data().isDefault) throw new Error("預設類別不可刪除。");
  const used = await getDocs(query(transactionsRef(uid), where("categoryId", "==", categoryId)));
  if (!used.empty) throw new Error("這個類別還有紀錄使用，請先將紀錄改派到其他類別。");
  await deleteDoc(doc(db, ...userPath(uid, "categories", categoryId)));
}

export { defaultCategories };
