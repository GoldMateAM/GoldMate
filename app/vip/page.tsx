"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {addDoc,collection,deleteDoc,doc,getDocs,onSnapshot,orderBy,query,serverTimestamp,updateDoc,where,writeBatch} from "firebase/firestore";
import {getDownloadURL,ref,uploadBytes} from "firebase/storage";
import {db,storage} from "@/lib/firebase";
import {useApp} from "@/components/providers";
import {VaultItem as BaseVaultItem} from "@/lib/types";
import {amountToAMD} from "@/lib/utils";
import {toast} from "sonner";
import {Archive,ArchiveRestore,Pencil,Trash2} from "lucide-react";
import {ImagePicker,ImagePickerItem} from "@/components/image-picker";
import {ImageLightbox} from "@/components/image-lightbox";

type VaultItem=BaseVaultItem & {
  purchasePrice?:number;
  purchaseCurrency?:"USD"|"AMD";
  archived?:boolean;
  archivedAt?:{toDate:()=>Date}|null;
};

const archiveLabels={
  hy:{active:"Ակտիվ զարդեր",archive:"Արխիվ",archiveItem:"Արխիվացնել",restore:"Վերականգնել",soldAt:"Վաճառքի ամսաթիվ",empty:"Այս բաժնում զարդեր չկան",confirm:"Արխիվացնե՞լ այս զարդը։ Այն կհեռացվի ընդհանուր հաշվարկներից։",delete:"Վերջնական ջնջե՞լ այս զարդը։",invalidEmail:"Մուտքագրեք վավեր էլ. հասցե",tooMany:"Չափազանց շատ զարդեր միաժամանակ կիսելու համար"},
  en:{active:"Active jewelry",archive:"Archive",archiveItem:"Archive",restore:"Restore",soldAt:"Sale date",empty:"No jewelry in this section",confirm:"Archive this item? It will be excluded from the totals.",delete:"Permanently delete this item?",invalidEmail:"Enter a valid email address",tooMany:"Too many items to share in a single operation"},
  ru:{active:"Активные украшения",archive:"Архив",archiveItem:"Архивировать",restore:"Восстановить",soldAt:"Дата продажи",empty:"В этом разделе нет украшений",confirm:"Архивировать украшение? Оно будет исключено из итогов.",delete:"Удалить украшение навсегда?",invalidEmail:"Введите корректный email",tooMany:"Слишком много украшений для одной операции"}
};

const emptyForm={name:"",category:"ring",color:"yellow",purity:585,weight:"",purchasePrice:"",purchaseCurrency:"AMD" as "USD"|"AMD",purchaseDate:"",acquiredFrom:"",notes:""};

export default function VIP(){
 const {profile,t,locale,currency,usdAmd,money,loading}=useApp();
 const [items,setItems]=useState<VaultItem[]>([]),[shared,setShared]=useState<string[]>([]),[email,setEmail]=useState(""),[buyRates,setBuyRates]=useState<Record<number,number>>({}),[open,setOpen]=useState(false),[editing,setEditing]=useState<VaultItem|null>(null),[images,setImages]=useState<ImagePickerItem[]>([]),[f,setF]=useState<any>(emptyForm),[saving,setSaving]=useState(false),[lightbox,setLightbox]=useState<{images:string[];index:number}|null>(null);
 const [search,setSearch]=useState("");
const [sortBy,setSortBy]=useState("date-desc");
const [purityFilter,setPurityFilter]=useState("all");
const formRef=useRef<HTMLDivElement>(null);
 const [itemsLoading,setItemsLoading]=useState(true);
 const [archiveView,setArchiveView]=useState(false);
 const [changingItem,setChangingItem]=useState<string|null>(null);
 const [sharing,setSharing]=useState(false);
 const shareInFlight=useRef(false);
 const labels=archiveLabels[locale]||archiveLabels.hy;
 const isAdmin=profile?.role==="admin";
 useEffect(()=>{if(!profile)return;setItemsLoading(true);let alive=true;const loadRate=()=>fetch("/api/market-rates",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(x=>{if(alive&&Array.isArray(x?.purities))setBuyRates(Object.fromEntries(x.purities.map((r:any)=>[Number(r.purity),Number(r.buyAMD||0)])))}).catch(()=>{});loadRate();const rateTimer=setInterval(loadRate,10000);if(isAdmin){const q=query(collection(db,"vipVaultItems"),orderBy("createdAt","desc"));const u=onSnapshot(q,s=>{setItems(s.docs.map(d=>({id:d.id,...d.data()} as VaultItem)));setItemsLoading(false)},e=>toast.error(e.message));const us=onSnapshot(doc(db,"settings","vip"),{includeMetadataChanges:true},s=>{if(!shareInFlight.current&&!s.metadata.hasPendingWrites)setShared((s.data()?.sharedEmails||[]) as string[])},e=>toast.error(e.message));return()=>{alive=false;clearInterval(rateTimer);u();us()}}else{const q=query(collection(db,"vipVaultItems"),where("sharedEmails","array-contains",String(profile.email||"").toLowerCase()));const u=onSnapshot(q,s=>{setItems(s.docs.map(d=>({id:d.id,...d.data()} as VaultItem)));setItemsLoading(false)},()=>{setItems([]);setItemsLoading(false)});return()=>{alive=false;clearInterval(rateTimer);u()}}},[profile?.id,isAdmin]);
 const activeItems=useMemo(()=>items.filter(x=>x.archived!==true),[items]);
 const archivedItems=useMemo(()=>items.filter(x=>x.archived===true),[items]);
 const listItems=archiveView?archivedItems:activeItems;
 const purchaseAMD=(x:VaultItem)=>x.purchasePrice!==undefined
   ? (x.purchaseCurrency==="USD"?(usdAmd>0?Number(x.purchasePrice)*usdAmd:Number(x.purchasePriceAMD||0)):Number(x.purchasePrice))
   : Number(x.purchasePriceAMD||0);
 const purchase=activeItems.reduce((a,x)=>a+purchaseAMD(x),0);
 const current=activeItems.reduce((a,x)=>a+Number(buyRates[x.purity]||0)*Number(x.weightGrams||0),0);
 const grams=activeItems.reduce((a,x)=>a+Number(x.weightGrams||0),0);
 const purityBreakdown=Array.from(new Set(activeItems.map(x=>Number(x.purity)))).sort((a,b)=>a-b).map(p=>{
   const rows=activeItems.filter(x=>Number(x.purity)===p);
   const grams=rows.reduce((a,x)=>a+Number(x.weightGrams||0),0);
   return {purity:p,grams,purchaseAMD:rows.reduce((a,x)=>a+purchaseAMD(x),0),currentAMD:grams*Number(buyRates[p]||0),count:rows.length};
 });
 const availablePurities=useMemo(()=>Array.from(new Set(listItems.map(x=>Number(x.purity)))).sort((a,b)=>a-b),[listItems]);

const visibleItems=useMemo(()=>{
  const q=search.trim().toLowerCase();

  const filtered=listItems.filter(x=>{
    const matchesSearch=
      !q ||
      String(x.name||"").toLowerCase().includes(q) ||
      String(x.acquiredFrom||"").toLowerCase().includes(q);

    const matchesPurity=
      purityFilter==="all" ||
      Number(x.purity)===Number(purityFilter);

    return matchesSearch && matchesPurity;
  });

  return [...filtered].sort((a,b)=>{
    switch(sortBy){

      case "price-desc":
        return purchaseAMD(b)-purchaseAMD(a);

      case "price-asc":
        return purchaseAMD(a)-purchaseAMD(b);

      case "weight-desc":
        return Number(b.weightGrams||0)-Number(a.weightGrams||0);

      case "weight-asc":
        return Number(a.weightGrams||0)-Number(b.weightGrams||0);

      case "name-asc":
        return String(a.name||"").localeCompare(
          String(b.name||""),
          undefined,
          {sensitivity:"base"}
        );

      case "name-desc":
        return String(b.name||"").localeCompare(
          String(a.name||""),
          undefined,
          {sensitivity:"base"}
        );

      case "date-asc":
        return String(a.purchaseDate||"").localeCompare(
          String(b.purchaseDate||"")
        );

      case "date-desc":
      default:
        return String(b.purchaseDate||"").localeCompare(
          String(a.purchaseDate||"")
        );
    }
  });

},[listItems,search,purityFilter,sortBy,usdAmd]);
 function newItem(){
  setArchiveView(false);
  setPurityFilter("all");
  setEditing(null);
  setImages([]);
  setF({...emptyForm,purchaseCurrency:currency});
  setOpen(true);

  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      formRef.current?.scrollIntoView({
        behavior:"smooth",
        block:"start"
      });
    });
  });
}
 function editItem(x:VaultItem){
  setEditing(x);

  setImages(
    (x.images||[]).map(url=>({
      kind:"existing" as const,
      url
    }))
  );

  setF({
    name:x.name||"",
    category:x.category||"ring",
    color:x.color||"yellow",
    purity:x.purity||585,
    weight:String(x.weightGrams||""),
    purchasePrice:String(x.purchasePrice!==undefined?x.purchasePrice:x.purchasePriceAMD||""),
    purchaseCurrency:x.purchaseCurrency||"AMD",
    purchaseDate:x.purchaseDate||"",
    acquiredFrom:x.acquiredFrom||"",
    notes:x.notes||""
  });

  setOpen(true);

  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      formRef.current?.scrollIntoView({
        behavior:"smooth",
        block:"start"
      });
    });
  });
}
 function closeForm(){setOpen(false);setEditing(null);setImages([]);setF({...emptyForm})}
 async function save(){if(!isAdmin||saving||shareInFlight.current)return;if(!f.name.trim()||!f.weight||!f.purchasePrice)return toast.error(t.error);const purchaseCurrency=(f.purchaseCurrency||currency) as "USD"|"AMD";if(purchaseCurrency==="USD"&&usdAmd<=0)return toast.error(t.error);setSaving(true);try{const imageUrls:string[]=[];for(const item of images.slice(0,10)){if(item.kind==="existing"){imageUrls.push(item.url);continue}const file=item.file;const r=ref(storage,`vip/${Date.now()}-${Math.random().toString(36).slice(2)}-${file.name}`);await uploadBytes(r,file);imageUrls.push(await getDownloadURL(r))}const purchasePrice=+f.purchasePrice;const payload={name:f.name,category:f.category,color:f.color,purity:+f.purity,weightGrams:+f.weight,purchasePrice,purchaseCurrency,purchasePriceAMD:editing&&purchasePrice===(editing.purchasePrice??editing.purchasePriceAMD)&&purchaseCurrency===(editing.purchaseCurrency||"AMD")?editing.purchasePriceAMD:Math.round(amountToAMD(purchasePrice,purchaseCurrency,usdAmd)),purchaseDate:f.purchaseDate,acquiredFrom:f.acquiredFrom,notes:f.notes,images:imageUrls,sharedEmails:shared,updatedAt:serverTimestamp()};if(editing)await updateDoc(doc(db,"vipVaultItems",editing.id),payload);else await addDoc(collection(db,"vipVaultItems"),{...payload,archived:false,archivedAt:null,createdAt:serverTimestamp()});closeForm();toast.success(t.success)}catch(e:any){toast.error(e.message)}finally{setSaving(false)}}
 async function saveShare(next:string[],clearInput=false){
   if(!isAdmin||shareInFlight.current||saving)return;
   shareInFlight.current=true;setSharing(true);
   try{
     const snap=await getDocs(collection(db,"vipVaultItems"));
     if(snap.size>=500)throw new Error(labels.tooMany);
     const b=writeBatch(db);
     b.set(doc(db,"settings","vip"),{sharedEmails:next},{merge:true});
     snap.forEach(s=>b.update(s.ref,{sharedEmails:next}));
     await b.commit();
     setShared(next);
     if(clearInput)setEmail("");
     toast.success(t.success);
   }catch(e:any){toast.error(e.message)}
   finally{shareInFlight.current=false;setSharing(false)}
 }
 async function addShare(){
   const v=email.trim().toLowerCase();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))return toast.error(labels.invalidEmail);
   await saveShare(Array.from(new Set([...shared,v])),true);
 }
 async function removeShare(v:string){await saveShare(shared.filter(x=>x!==v))}
 async function changeArchive(x:VaultItem,archived:boolean){
   if(!isAdmin||changingItem||saving)return;
   setChangingItem(x.id);
   try{
     await updateDoc(doc(db,"vipVaultItems",x.id),{
       archived,archivedAt:archived?serverTimestamp():null,updatedAt:serverTimestamp()
     });
     if(editing?.id===x.id)closeForm();
     toast.success(t.success);
   }catch(e:any){toast.error(e.message)}finally{setChangingItem(null)}
 }
 async function removeItem(id:string){
   if(!isAdmin||changingItem||saving||!window.confirm(labels.delete))return;
   setChangingItem(id);
   try{await deleteDoc(doc(db,"vipVaultItems",id));if(editing?.id===id)closeForm();toast.success(t.success)}
   catch(e:any){toast.error(e.message)}finally{setChangingItem(null)}
 }
 function archiveDate(x:VaultItem){
   const date=x.archivedAt?.toDate?.();
   return date?date.toLocaleString(locale==="hy"?"hy-AM":locale==="ru"?"ru-RU":"en-GB",{dateStyle:"medium",timeStyle:"short"}):"—";
 }
 function purchaseMoney(x:VaultItem){if(x.purchasePrice===undefined)return money(x.purchasePriceAMD);const original=Number(x.purchasePrice||0);const amd=x.purchaseCurrency==="USD"?original*usdAmd:original;if(currency==="AMD")return `${Math.round(amd).toLocaleString("hy-AM")} ֏`;if(usdAmd<=0)return x.purchaseCurrency==="USD"?`$${original.toLocaleString("en-US",{maximumFractionDigits:2})}`:`${Math.round(original).toLocaleString("hy-AM")} ֏`;return `$${(amd/usdAmd).toLocaleString("en-US",{minimumFractionDigits:0,maximumFractionDigits:2})}`}
 if(loading||(!isAdmin&&!!profile&&itemsLoading))
  return <main className="shell page">
    <div className="empty">{t.loading}</div>
  </main>;
 if(!profile)return <main className="shell page"><div className="not-found"><div><strong>404</strong><p>{t.error}</p></div></div></main>;
 if(!isAdmin&&!items.length)return <main className="shell page"><div className="not-found"><div><strong>404</strong><p>{t.error}</p></div></div></main>;
 return <main className="shell page"><div className="seller-head"><div className="page-title"><div className="eyebrow">GoldMate</div><h1>{t.vipTitle}</h1><p>{t.vipText}</p></div>{isAdmin?<button className="btn-primary" onClick={newItem}>+ {t.addVault}</button>:<span className="status-pill">{t.readOnly}</span>}</div><div className="stats"><div className="stat"><span>{t.purchaseValue}</span><strong>{money(purchase)}</strong>{purityBreakdown.length>0&&<div style={{marginTop:10,paddingTop:9,borderTop:"1px solid var(--line)",display:"grid",gap:6}}>{purityBreakdown.map(x=><div key={x.purity} style={{display:"flex",justifyContent:"space-between",gap:10,fontSize:12}}><span className="muted">{x.purity}</span><span>{money(x.purchaseAMD)}</span></div>)}</div>}</div><div className="stat"><span>{t.currentValue}</span><strong>{money(current)}</strong>{purityBreakdown.length>0&&<div style={{marginTop:10,paddingTop:9,borderTop:"1px solid var(--line)",display:"grid",gap:6}}>{purityBreakdown.map(x=><div key={x.purity} style={{display:"flex",justifyContent:"space-between",gap:10,fontSize:12}}><span className="muted">{x.purity}</span><span>{money(x.currentAMD)}</span></div>)}</div>}</div><div className="stat"><span>{t.totalWeight}</span><strong>{grams.toFixed(2)} g</strong>{purityBreakdown.length>0&&<div style={{marginTop:10,paddingTop:9,borderTop:"1px solid var(--line)",display:"grid",gap:6}}>{purityBreakdown.map(x=><div key={x.purity} style={{display:"flex",justifyContent:"space-between",gap:10,fontSize:12}}><span className="muted">{x.purity}</span><span>{x.grams.toFixed(2)} g</span></div>)}</div>}</div><div className="stat"><span>{t.items}</span><strong>{String(activeItems.length)}</strong>{purityBreakdown.length>0&&<div style={{marginTop:10,paddingTop:9,borderTop:"1px solid var(--line)",display:"grid",gap:6}}>{purityBreakdown.map(x=><div key={x.purity} style={{display:"flex",justifyContent:"space-between",gap:10,fontSize:12}}><span className="muted">{x.purity}</span><span>{x.count}</span></div>)}</div>}</div></div>{isAdmin&&<div className="panel" style={{marginTop:20}}><h2>{t.share}</h2><div style={{display:"flex",gap:8}}><input className="field" placeholder={t.email} disabled={sharing} value={email} onChange={e=>setEmail(e.target.value)}/><button className="btn-primary" disabled={sharing||saving} onClick={addShare}>{sharing?t.loading:t.addEmail}</button></div><div className="share-list">{shared.map(x=><span className="share-chip" key={x}>{x} <button style={{background:"none",border:0,color:"#e6aaa0"}} disabled={sharing||saving} onClick={()=>removeShare(x)}>×</button></span>)}</div></div>}{open&&isAdmin&&<div ref={formRef} className="panel" style={{marginTop:20,scrollMarginTop:100}}><div className="form-grid"><label><span className="form-label">{t.name}</span><input className="field" value={f.name} onChange={e=>setF({...f,name:e.target.value})}/></label><label><span className="form-label">{t.category}</span><select className="field" value={f.category} onChange={e=>setF({...f,category:e.target.value})}>{["ring","earrings","necklace","bracelet","chain","pendant","other"].map(x=><option key={x} value={x}>{t[x as keyof typeof t] as string}</option>)}</select></label><label><span className="form-label">{t.color}</span><select className="field" value={f.color} onChange={e=>setF({...f,color:e.target.value})}>{["yellow","white","rose","mixed"].map(x=><option key={x} value={x}>{t[x as keyof typeof t] as string}</option>)}</select></label><label><span className="form-label">{t.purity}</span><select className="field" value={f.purity} onChange={e=>setF({...f,purity:e.target.value})}>{[585,750,900,916,958,995,999].map(x=><option key={x}>{x}</option>)}</select></label><label><span className="form-label">{t.weight}</span><input className="field" type="number" min="0" step=".01" value={f.weight} onChange={e=>setF({...f,weight:e.target.value})}/></label><label><span className="form-label">{t.purchasePrice}</span><div style={{display:"grid",gridTemplateColumns:"1fr auto",gap:8}}><input className="field" type="number" min="0" step=".01" value={f.purchasePrice} onChange={e=>setF({...f,purchasePrice:e.target.value})}/><div className="currency-switch">{(["USD","AMD"] as const).map(c=><button type="button" key={c} onClick={()=>setF({...f,purchaseCurrency:c})} className={f.purchaseCurrency===c?"selected":""}>{c==="USD"?"$":"֏"}</button>)}</div></div></label><label><span className="form-label">{t.purchaseDate}</span><input className="field" type="date" value={f.purchaseDate} onChange={e=>setF({...f,purchaseDate:e.target.value})}/></label><label><span className="form-label">{t.acquiredFrom}</span><input className="field" value={f.acquiredFrom} onChange={e=>setF({...f,acquiredFrom:e.target.value})}/></label><label className="full"><span className="form-label">{t.note}</span><textarea className="field" value={f.notes} onChange={e=>setF({...f,notes:e.target.value})}/></label><div className="full"><ImagePicker items={images} onChange={setImages} label={t.photos}/></div></div><div style={{display:"flex",gap:10,marginTop:14}}><button className="btn-primary" disabled={saving||sharing||!!changingItem} onClick={save}>{saving?t.loading:t.save}</button><button className="btn-secondary" disabled={saving} onClick={closeForm}>{t.close}</button></div></div>}<div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:24}}>
  <button type="button" className={!archiveView?"btn-primary":"btn-secondary"} aria-pressed={!archiveView} onClick={()=>{setArchiveView(false);setPurityFilter("all")}}>{labels.active} · {activeItems.length}</button>
  <button type="button" className={archiveView?"btn-primary":"btn-secondary"} aria-pressed={archiveView} onClick={()=>{setArchiveView(true);setPurityFilter("all")}}>{labels.archive} · {archivedItems.length}</button>
</div><div
  style={{
    display:"grid",
    gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,190px),1fr))",
    gap:10,
    marginTop:24,
    marginBottom:16
  }}
>
  <input
    className="field"
    placeholder="Որոնել ըստ անվան..."
    value={search}
    onChange={e=>setSearch(e.target.value)}
  />

  <select
    className="field"
    value={purityFilter}
    onChange={e=>setPurityFilter(e.target.value)}
  >
    <option value="all">Բոլոր պրոբաները</option>

    {availablePurities.map(p=>(
      <option key={p} value={p}>
        {p}
      </option>
    ))}
  </select>

  <select
    className="field"
    value={sortBy}
    onChange={e=>setSortBy(e.target.value)}
  >
    <option value="date-desc">
      Ամսաթիվ · նորից հին
    </option>

    <option value="date-asc">
      Ամսաթիվ · հնից նոր
    </option>

    <option value="price-desc">
      Գին · բարձրից ցածր
    </option>

    <option value="price-asc">
      Գին · ցածրից բարձր
    </option>

    <option value="weight-desc">
      Քաշ · բարձրից ցածր
    </option>

    <option value="weight-asc">
      Քաշ · ցածրից բարձր
    </option>

    <option value="name-asc">
      Անուն · Ա → Ֆ
    </option>

    <option value="name-desc">
      Անուն · Ֆ → Ա
    </option>
  </select>
</div>{!visibleItems.length&&<div className="empty">{labels.empty}</div>}<div className="vault-grid">{visibleItems.map(x=><article className="vault-card" key={x.id}>{x.images?.[0]&&<button className="vault-image-button" onClick={()=>setLightbox({images:x.images,index:0})}><img src={x.images[0]} alt={x.name}/>{x.images.length>1&&<span className="image-count">+{x.images.length-1}</span>}</button>}<div className="vault-body"><h3>{x.name}</h3><div className="product-meta">{x.purity} · {x.weightGrams}g · {t[x.color as keyof typeof t] as string}</div><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginTop:14}}><div className="spec"><span>{t.purchasePrice}</span><strong>{purchaseMoney(x)}</strong></div><div className="spec"><span>{t.currentValue}</span><strong>{money(Number(buyRates[x.purity]||0)*Number(x.weightGrams||0))}</strong></div></div><p className="muted">{x.purchaseDate} · {x.acquiredFrom}</p>{x.archived===true&&<p className="muted">{labels.soldAt}: {archiveDate(x)}</p>}{isAdmin&&<div className="vault-actions" style={{flexWrap:"wrap"}}><button className="btn-secondary" disabled={saving||!!changingItem} onClick={()=>editItem(x)} aria-label={t.editProfile}><Pencil size={15}/></button><button className="btn-secondary" disabled={saving||!!changingItem} onClick={()=>changeArchive(x,x.archived!==true)}>{x.archived===true?<ArchiveRestore size={15}/>:<Archive size={15}/>} {x.archived===true?labels.restore:labels.archiveItem}</button><button className="btn-danger" disabled={saving||!!changingItem} onClick={()=>removeItem(x.id)} aria-label={labels.delete}><Trash2 size={15}/></button></div>}</div></article>)}</div>{lightbox&&<ImageLightbox images={lightbox.images} index={lightbox.index} onClose={()=>setLightbox(null)} onChange={i=>setLightbox(v=>v?{...v,index:i}:v)}/>}</main>
}
