"use client";

import {useEffect,useState} from "react";
import {ArrowLeft,ArrowRight,Star,X} from "lucide-react";
import {useApp} from "./providers";
import {toast} from "sonner";

export type ImagePickerItem=
  | {kind:"existing";url:string}
  | {kind:"file";file:File};

type ModernProps={
  items:ImagePickerItem[];
  onChange:(items:ImagePickerItem[])=>void;
  label:string;
  max?:number;
};

type LegacyProps={
  existing:string[];
  onExistingChange:(items:string[])=>void;
  files:File[];
  onFilesChange:(items:File[])=>void;
  label:string;
  max?:number;
};
type Props=ModernProps|LegacyProps;

function Preview({item}:{item:ImagePickerItem}){
  const [src,setSrc]=useState(item.kind==="existing" ? item.url : "");

  useEffect(()=>{
    if(item.kind==="existing"){
      setSrc(item.url);
      return;
    }

    const objectUrl=URL.createObjectURL(item.file);
    setSrc(objectUrl);

    return ()=>{
      URL.revokeObjectURL(objectUrl);
    };
  },[item]);

  if(!src){
    return <div style={{width:"100%",height:"100%"}}/>;
  }

  return (
    <img
      src={src}
      alt=""
      draggable={false}
      style={{
        width:"100%",
        height:"100%",
        objectFit:"cover",
        display:"block"
      }}
    />
  );
}

export function ImagePicker(props:Props){
  const legacy=!("items" in props);
  const items:ImagePickerItem[]= "items" in props ? props.items : [
    ...props.existing.map(url=>({kind:"existing" as const,url})),
    ...props.files.map(file=>({kind:"file" as const,file}))
  ];
  const onChange=(next:ImagePickerItem[])=>{
    if("items" in props)props.onChange(next);
    else{
      props.onExistingChange(next.flatMap(item=>item.kind==="existing"?[item.url]:[]));
      props.onFilesChange(next.flatMap(item=>item.kind==="file"?[item.file]:[]));
    }
  };
  const {label,max=10}=props;
  const canMove=(from:number,to:number)=>from>=0&&to>=0&&from<items.length&&to<items.length&&from!==to&&(!legacy||items[from].kind===items[to].kind);

  const {locale}=useApp();
  const words={
    hy:{main:"Հիմնական",makeMain:"Դարձնել հիմնական",left:"Տեղափոխել ձախ",right:"Տեղափոխել աջ",remove:"Հեռացնել նկարը",drag:"Քաշեք՝ հերթականությունը փոխելու համար"},
    en:{main:"Main",makeMain:"Set as main",left:"Move left",right:"Move right",remove:"Remove image",drag:"Drag to reorder"},
    ru:{main:"Главное",makeMain:"Сделать главным",left:"Переместить влево",right:"Переместить вправо",remove:"Удалить фото",drag:"Перетащите для сортировки"}
  }[locale];
  const [dragIndex,setDragIndex]=useState<number|null>(null);
  const [converting,setConverting]=useState(false);
  const [overIndex,setOverIndex]=useState<number|null>(null);

  const reorder=(from:number,to:number)=>{
    if(!canMove(from,to))return;

    const next=[...items];
    const [moved]=next.splice(from,1);
    next.splice(to,0,moved);
    onChange(next);
  };

  const remove=(index:number)=>{
    onChange(items.filter((_,i)=>i!==index));
  };

  return (
    <div className="image-picker">
      <span className="form-label">
        {label} · {items.length}/{max}
      </span>

      <div className="image-preview-grid">
        {items.map((item,i)=>(
          <div key={i} style={{minWidth:0,display:"grid",gap:4}}>
          <div
            className="image-preview"
            draggable
            onDragStart={e=>{
              setDragIndex(i);
              setOverIndex(i);
              e.dataTransfer.effectAllowed="move";
              e.dataTransfer.setData("text/plain",String(i));
            }}
            onDragEnter={e=>{
              e.preventDefault();
              if(dragIndex!==null) setOverIndex(i);
            }}
            onDragOver={e=>{
              e.preventDefault();
              e.dataTransfer.dropEffect="move";
              if(dragIndex!==null) setOverIndex(i);
            }}
            onDrop={e=>{
              e.preventDefault();

              if(dragIndex!==null){
                reorder(dragIndex,i);
              }

              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragEnd={()=>{
              setDragIndex(null);
              setOverIndex(null);
            }}
            style={{
              cursor:dragIndex===i ? "grabbing" : "grab",
              opacity:dragIndex===i ? .55 : 1,
              outline:
                overIndex===i &&
                dragIndex!==null &&
                dragIndex!==i
                  ? "2px solid rgba(231,201,0,.7)"
                  : "none",
              outlineOffset:2
            }}
            title={words.drag}
          >
            <Preview key={item.kind==="existing"?item.url:`${item.file.name}-${item.file.size}-${item.file.lastModified}`} item={item}/>
            {i===0&&<span style={{position:"absolute",left:4,bottom:4,maxWidth:"calc(100% - 8px)",background:"rgba(2,8,18,.86)",color:"#e7c900",padding:"3px 5px",borderRadius:5,fontSize:10,display:"flex",alignItems:"center",gap:3}}><Star size={11} fill="currentColor"/>{words.main}</span>}

            <button
              type="button"
              onPointerDown={e=>e.stopPropagation()}
              onMouseDown={e=>e.stopPropagation()}
              onDragStart={e=>e.stopPropagation()}
              onClick={e=>{
                e.preventDefault();
                e.stopPropagation();
                remove(i);
              }}
              aria-label={words.remove}
              title={words.remove}
            >
              <X size={15}/>
            </button>
          </div>
          {items.length>1&&<div style={{display:"flex",justifyContent:"center",gap:2}}>
            <button type="button" className="btn-secondary" style={{padding:4,minWidth:26}} disabled={!canMove(i,i-1)} title={words.left} aria-label={words.left} onClick={()=>reorder(i,i-1)}><ArrowLeft size={14}/></button>
            <button type="button" className="btn-secondary" style={{padding:4,minWidth:26}} disabled={!canMove(i,0)} title={words.makeMain} aria-label={words.makeMain} onClick={()=>reorder(i,0)}><Star size={14} fill={i===0?"currentColor":"none"}/></button>
            <button type="button" className="btn-secondary" style={{padding:4,minWidth:26}} disabled={!canMove(i,i+1)} title={words.right} aria-label={words.right} onClick={()=>reorder(i,i+1)}><ArrowRight size={14}/></button>
          </div>}
          </div>
        ))}
      </div>

      {items.length<max&&(
  <input
    className="field"
    type="file"
    multiple
    disabled={converting}
    accept="image/*,.heic,.heif"
    onChange={async e=>{
      const selected=Array.from(e.currentTarget.files||[]);
      e.currentTarget.value="";

      const free=Math.max(0,max-items.length);
      const incoming:ImagePickerItem[]=[];

      setConverting(true);

      try{
        for(const file of selected.slice(0,free)){
          let result=file;

          if(
            /\.(heic|heif)$/i.test(file.name) ||
            /heic|heif/i.test(file.type)
          ){
            const {heicTo}=await import("heic-to");

            const blob=await heicTo({
              blob:file,
              type:"image/jpeg",
              quality:0.92
            });

            result=new File(
              [blob],
              file.name.replace(/\.[^.]+$/,"")+".jpg",
              {type:"image/jpeg"}
            );
          }

          incoming.push({
            kind:"file",
            file:result
          });
        }

        if(incoming.length){
          onChange([...items,...incoming]);
        }
      }catch(error){
        console.error(error);
        toast.error("Image conversion failed");
      }finally{
        setConverting(false);
      }
    }}
  />
)}

{converting&&(
  <div className="muted">
    {locale==="hy"
      ?"Նկարները մշակվում են..."
      :locale==="ru"
      ?"Обработка фотографий..."
      :"Processing images..."}
  </div>
)}
    </div>
  );
}
