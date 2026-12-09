import { useEffect, useState } from "react";

export default function MenuGroupManagement({ baseUrl, categories, apiRequest }) {
  const [groups, setGroups] = useState([]);
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const endpoint = `${baseUrl}/menu-groups/`;
  const load = async () => {
    setBusy(true); setReady(false); setMessage("");
    try { const data = await apiRequest(endpoint); setGroups(data.groups); setRevision(data.revision); setReady(true); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  useEffect(() => { let cancelled = false; setBusy(true); setReady(false);
    apiRequest(endpoint).then(data => { if (!cancelled) { setGroups(data.groups); setRevision(data.revision); setReady(true); } }).catch(e => { if (!cancelled) setMessage(e.message); }).finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [endpoint, apiRequest]);
  const update = (i, patch) => setGroups(old => old.map((g, j) => j === i ? {...g, ...patch} : g));
  const move = (list, i, delta) => { const copy = [...list]; const j = i+delta; if (j>=0 && j<copy.length) [copy[i],copy[j]]=[copy[j],copy[i]]; return copy; };
  const save = async e => {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const data = await apiRequest(endpoint, {method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify({revision, groups:groups.map(g=>({...g,name:g.name.trim()}))})});
      setRevision(data.revision); setGroups(data.groups); setMessage("Menu groups saved. Customer menu refreshes automatically.");
    } catch(e) { setMessage(e.message); }
    finally { setBusy(false); }
  };
  const assigned = new Set(groups.flatMap(g => g.category_ids));
  const buttonStyle = {margin: "4px", padding: "6px 10px", cursor: "pointer"};
  return <section className="menu-category-panel">
    <div className="menu-panel-heading"><div><h2>Menu Groups</h2><p>Organize existing categories into display groups. This does not change timings, stock or prices. Unassigned categories remain in All menus.</p></div></div>
    <button type="button" style={buttonStyle} disabled={busy} onClick={() => {if (!ready || window.confirm("Reload saved groups and discard unsaved group edits?")) load();}}>Reload groups</button>
    {message && <p role="status">{message}</p>}
    {ready && <form onSubmit={save}>
      <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
      {groups.map((g,i)=><div key={i} style={{border:"1px solid #d8d8d8",borderRadius:8,padding:12,margin:"12px 0"}}>
        <label className="admin-category-field"><span>Group name</span><input required maxLength={100} value={g.name} onChange={e=>update(i,{name:e.target.value})}/></label>
        <label><input type="checkbox" checked={g.enabled} onChange={e=>update(i,{enabled:e.target.checked})}/> Show group on customer website</label>
        <div><button type="button" style={buttonStyle} disabled={i===0} onClick={()=>setGroups(old=>move(old,i,-1))}>Move group up</button><button type="button" style={buttonStyle} disabled={i===groups.length-1} onClick={()=>setGroups(old=>move(old,i,1))}>Move group down</button><button type="button" style={buttonStyle} onClick={()=>setGroups(old=>old.filter((_,j)=>j!==i))}>Remove group</button></div>
        <p><strong>Assigned categories (display order)</strong></p>
        {g.category_ids.map((id,j)=><div key={id}>{categories.find(c=>c.id===id)?.name || `Category ${id} (not loaded)`}<button type="button" style={buttonStyle} disabled={j===0} onClick={()=>update(i,{category_ids:move(g.category_ids,j,-1)})}>↑</button><button type="button" style={buttonStyle} disabled={j===g.category_ids.length-1} onClick={()=>update(i,{category_ids:move(g.category_ids,j,1)})}>↓</button><button type="button" style={buttonStyle} onClick={()=>update(i,{category_ids:g.category_ids.filter(x=>x!==id)})}>Unassign</button></div>)}
        <label className="admin-category-field"><span>Add existing category</span><select value="" onChange={e=>{if(e.target.value)update(i,{category_ids:[...g.category_ids,Number(e.target.value)]});}}><option value="">Select category</option>{categories.filter(c=>!assigned.has(c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      </div>)}
      <button type="button" className="menu-refresh-button" disabled={groups.length>=50} onClick={()=>setGroups(old=>[...old,{name:"",enabled:true,category_ids:[]}])}>Add group</button>{" "}
      <button type="submit" className="menu-refresh-button">Save menu groups</button>
      </fieldset>
    </form>}
  </section>;
}
