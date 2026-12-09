import { useEffect, useState } from "react";

export default function MenuVariantManagement({ baseUrl, items, apiRequest }) {
  const [groups,setGroups]=useState([]), [revision,setRevision]=useState(0), [ready,setReady]=useState(false), [busy,setBusy]=useState(false), [message,setMessage]=useState("");
  const endpoint=`${baseUrl}/menu-variants/`;
  const apply=data=>{setGroups(data.groups);setRevision(data.revision);setReady(true);};
  const load=async()=>{setReady(false);setBusy(true);setMessage("");try{apply(await apiRequest(endpoint));}catch(e){setMessage(e.message);}finally{setBusy(false);}};
  useEffect(()=>{let cancelled=false;setReady(false);setBusy(true);setMessage("");apiRequest(endpoint).then(data=>{if(!cancelled)apply(data);}).catch(e=>{if(!cancelled)setMessage(e.message);}).finally(()=>{if(!cancelled)setBusy(false);});return()=>{cancelled=true;};},[endpoint,apiRequest]);
  const update=(i,patch)=>setGroups(old=>old.map((g,j)=>j===i?{...g,...patch}:g));
  const move=(ids,j,delta)=>{const copy=[...ids];if(j+delta>=0&&j+delta<copy.length)[copy[j],copy[j+delta]]=[copy[j+delta],copy[j]];return copy;};
  const save=async e=>{e.preventDefault();setBusy(true);setMessage("");try{apply(await apiRequest(endpoint,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision,groups})}));setMessage("Food variants saved. Existing food records and prices are unchanged.");}catch(e){setMessage(e.message);}finally{setBusy(false);}};
  const assigned=new Set(groups.flatMap(g=>g.item_ids));
  const btn={margin:4,padding:"6px 10px"};
  return <section className="menu-category-panel">
    <div className="menu-panel-heading"><div><h2>Food Variants</h2><p>Create or edit each variant in the existing Food Items editor first (for example Cream Soup - Veg and Cream Soup - Chicken). Then group two or more items from the same category into one customer card. Each item keeps its own price, stock, Veg/Non-Veg and offers. Removing a group does not delete food items.</p></div></div>
    <button type="button" style={btn} disabled={busy} onClick={()=>{if(!ready||window.confirm("Reload saved variants and discard unsaved edits?"))load();}}>Reload variants</button>
    {message&&<p role="status">{message}</p>}
    {ready&&<form onSubmit={save}><fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
      {groups.map((g,i)=>{const first=items.find(x=>g.item_ids.includes(x.id));return <div key={i} style={{border:"1px solid #d8d8d8",borderRadius:8,padding:12,margin:"12px 0"}}>
        <label className="admin-category-field"><span>Customer card name</span><input required maxLength={100} value={g.name} onChange={e=>update(i,{name:e.target.value})}/></label>
        <label><input type="checkbox" checked={g.enabled} onChange={e=>update(i,{enabled:e.target.checked})}/> Show as one variant card</label>
        {g.item_ids.map((id,j)=>{const item=items.find(x=>x.id===id);return <div key={id}>{item?`${item.name} — ₹${item.price} (${item.is_veg?"Veg":"Non-Veg"}, ${item.availability})`:`Item ${id} (missing — unassign before saving)`}<button type="button" style={btn} disabled={j===0} onClick={()=>update(i,{item_ids:move(g.item_ids,j,-1)})}>↑</button><button type="button" style={btn} disabled={j===g.item_ids.length-1} onClick={()=>update(i,{item_ids:move(g.item_ids,j,1)})}>↓</button><button type="button" style={btn} onClick={()=>update(i,{item_ids:g.item_ids.filter(x=>x!==id)})}>Unassign</button></div>;})}
        <label className="admin-category-field"><span>Add existing variant</span><select value="" disabled={g.item_ids.length>=30} onChange={e=>{if(e.target.value)update(i,{item_ids:[...g.item_ids,Number(e.target.value)]});}}><option value="">Choose food item</option>{items.filter(x=>!assigned.has(x.id)&&(!first||x.category===first.category)).map(x=><option key={x.id} value={x.id}>{x.category_name}: {x.name} — ₹{x.price}</option>)}</select></label>
        <button type="button" style={btn} onClick={()=>setGroups(old=>old.filter((_,j)=>j!==i))}>Remove variant group</button>
      </div>;})}
      <button type="button" className="menu-refresh-button" disabled={groups.length>=100} onClick={()=>setGroups(old=>[...old,{name:"",enabled:true,item_ids:[]}])}>Add variant group</button>{" "}
      <button type="submit" className="menu-refresh-button" disabled={groups.some(g=>g.item_ids.length<2)}>Save food variants</button>
    </fieldset></form>}
  </section>;
}
