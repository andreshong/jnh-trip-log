import React, { useState, useRef } from "react";
import DatePicker, { registerLocale } from "react-datepicker";
import ko from "date-fns/locale/ko";
import "react-datepicker/dist/react-datepicker.css";

registerLocale("ko", ko);

const SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbxJUKjLg7GwRlNjgxjD8fYORxHpja8iUjLMtnFpL7Z5WPYRVx-eJNkwjCtSaM4NtnrU/exec";

const CLOUDINARY_CLOUD = "dnpjtsy7c";
const CLOUDINARY_PRESET = "jnh-trip-log";

const WORK_TYPES  = ["시운전","AS","영업","기타"];
const DEPARTMENTS = [
  "영업1팀","영업2팀","구매팀","생산관리팀","가공팀",
  "제관팀","조립1팀","조립2팀","전기팀","품질관리팀",
  "AS팀","기술1팀","기술2팀","기술3팀",
];
const POSITIONS    = ["대표","부사장","전무","이사","부장","차장","과장","대리","사원"];
const COST_ITEMS   = ["교통비","숙박비","식사비","간식비","재료비","소모품비","기타 비용"];
const PHOTO_SLOTS  = ["정면","후면","측면(우)","측면(좌)","기타 1","기타 2"];
const RECEIPT_SLOTS= ["영수증 1","영수증 2","영수증 3","영수증 4","영수증 5","영수증 6"];
const DAY_KO       = ["일","월","화","수","목","금","토"];

const fmtDT = (d) => {
  if (!d) return "";
  return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,"0")}.${String(d.getDate()).padStart(2,"0")} ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
};
const fmtDate = (d) => {
  if (!d) return "";
  return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,"0")}.${String(d.getDate()).padStart(2,"0")}(${DAY_KO[d.getDay()]})`;
};

const blankForm = () => ({
  projectName:"", productName:"",
  workType:"", department:"", employeeName:"", position:"",
  visitCountry:"", visitCity:"",
  departureDateObj: new Date(),
  returnDateObj:    new Date(),
  writeDateObj:     new Date(),
  visitCompany:"",
  content:"",
  photos:   Array(6).fill(null),
  costs:    Object.fromEntries(COST_ITEMS.map(k=>[k,""])),
  receipts: Array(6).fill(null),
});

// Cloudinary 업로드
async function uploadToCloudinary(base64) {
  if (!base64) return "";
  try {
    const formData = new FormData();
    formData.append("file", base64);
    formData.append("upload_preset", CLOUDINARY_PRESET);
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`,
      { method: "POST", body: formData }
    );
    const data = await res.json();
    return data.secure_url || "";
  } catch {
    return "";
  }
}

async function sendToSheet(form) {
  const total = COST_ITEMS.reduce((s,k)=>s+(parseInt(form.costs[k])||0),0);

  // 사진 Cloudinary 업로드
  const photoUrls   = await Promise.all(form.photos.map(p   => uploadToCloudinary(p?.url||null)));
  const receiptUrls = await Promise.all(form.receipts.map(p => uploadToCloudinary(p?.url||null)));

  const payload = {
    projectName:   form.projectName,
    productName:   form.productName,
    workType:      form.workType,
    department:    form.department,
    employeeName:  form.employeeName,
    position:      form.position,
    visitCountry:  form.visitCountry,
    visitCity:     form.visitCity,
    departureDate: fmtDT(form.departureDateObj),
    returnDate:    fmtDT(form.returnDateObj),
    writeDate:     fmtDate(form.writeDateObj),
    visitCompany:  form.visitCompany,
    content:       form.content,
    photos:   photoUrls,
    receipts: receiptUrls,
    ...Object.fromEntries(COST_ITEMS.map(k=>[k, form.costs[k]||0])),
    totalCost: total,
  };

  const url = `${SCRIPT_URL}?data=${encodeURIComponent(JSON.stringify(payload))}`;
  const img = new Image();
  img.src = url;
}

export default function App() {
  const [form,       setForm]       = useState(blankForm());
  const [errors,     setErrors]     = useState({});
  const [saveStatus, setSaveStatus] = useState("idle");
  const [view,       setView]       = useState("form");
  const [logs,       setLogs]       = useState([]);
  const [selectedLog,setSelectedLog]= useState(null);
  const photoRefs   = useRef(Array(6).fill(null));
  const receiptRefs = useRef(Array(6).fill(null));

  const set     = (k,v) => setForm(f=>({...f,[k]:v}));
  const setCost = (k,v) => setForm(f=>({...f,costs:{...f.costs,[k]:v}}));
  const totalCost = COST_ITEMS.reduce((s,k)=>s+(parseInt(form.costs[k])||0),0);

  const handlePhotoUpload = (idx, e, type) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const slot = { name: file.name, url: ev.target.result };
      if (type==="photo")
        setForm(f=>{ const a=[...f.photos];   a[idx]=slot; return {...f,photos:a};   });
      else
        setForm(f=>{ const a=[...f.receipts]; a[idx]=slot; return {...f,receipts:a}; });
    };
    reader.readAsDataURL(file);
  };
  const removePhoto = (idx,type) => {
    if (type==="photo")   setForm(f=>{ const a=[...f.photos];   a[idx]=null; return {...f,photos:a};   });
    else                  setForm(f=>{ const a=[...f.receipts]; a[idx]=null; return {...f,receipts:a}; });
  };

  const validate = () => {
    const e={};
    if (!form.projectName.trim())  e.projectName="필수";
    if (!form.workType)            e.workType="필수";
    if (!form.department)          e.department="필수";
    if (!form.employeeName.trim()) e.employeeName="필수";
    if (!form.position)            e.position="필수";
    if (!form.visitCountry.trim()) e.visitCountry="필수";
    if (!form.visitCity.trim())    e.visitCity="필수";
    if (!form.visitCompany.trim()) e.visitCompany="필수";
    if (!form.content.trim())      e.content="필수";
    setErrors(e);
    return Object.keys(e).length===0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSaveStatus("saving");
    try {
      await sendToSheet(form);
      setLogs(prev=>[{
        ...form,
        id: Date.now(),
        totalCost,
        departureDate: fmtDT(form.departureDateObj),
        returnDate:    fmtDT(form.returnDateObj),
        writeDate:     fmtDate(form.writeDateObj),
      },...prev]);
      setSaveStatus("success");
      setTimeout(()=>{ setSaveStatus("idle"); setForm(blankForm()); },2200);
    } catch {
      setSaveStatus("error");
      setTimeout(()=>setSaveStatus("idle"),3000);
    }
  };

  return (
    <div style={S.root}>
      <style>{DATEPICKER_CSS}</style>
      <header style={S.header}>
        <div style={S.headerInner}>
          <div style={S.brand}>
            <div style={S.brandMark}>JNH</div>
            <div>
              <div style={S.brandTitle}>해외출장일지</div>
              <div style={S.brandSub}>Overseas Business Trip Report</div>
            </div>
          </div>
          <nav style={{display:"flex",gap:8}}>
            <NavBtn active={view==="form"} onClick={()=>setView("form")}>＋ 작성</NavBtn>
            <NavBtn active={view==="list"} onClick={()=>setView("list")}>
              ≡ 목록{logs.length>0&&<span style={S.badge}>{logs.length}</span>}
            </NavBtn>
          </nav>
        </div>
      </header>

      <main style={S.main}>
        <div style={S.sheetsBanner}>
          <span>📊</span>
          <div>
            <div style={{fontSize:13,fontWeight:600,color:"#86efac"}}>Google Sheets + Cloudinary 연동 활성화</div>
            <div style={{fontSize:11,color:"#4ade80",opacity:0.8,marginTop:2}}>사진은 Cloudinary에, 데이터는 Sheets에 자동 기록됩니다</div>
          </div>
          <span style={S.dot}/>
        </div>

        {view==="form" && (
          <div style={S.card}>
            <SectionTitle icon="📋" title="JNH 해외출장일지"/>
            {saveStatus==="saving" && <Banner type="info">⏳ 저장 중... 사진 업로드 포함 시 20~30초 소요됩니다.</Banner>}
            {saveStatus==="success"&& <Banner type="ok">✅ 저장 완료! Sheets 및 Cloudinary에 기록되었습니다.</Banner>}
            {saveStatus==="error"  && <Banner type="err">❌ 저장 실패. 네트워크를 확인해 주세요.</Banner>}

            <div style={S.grid2}>
              <Field label="프로젝트명" required error={errors.projectName}>
                <input style={{...S.input,...(errors.projectName?S.inputErr:{})}}
                  placeholder="프로젝트명 입력" value={form.projectName}
                  onChange={e=>set("projectName",e.target.value)}/>
              </Field>
              <Field label="제품명">
                <input style={S.input} placeholder="제품명 입력" value={form.productName}
                  onChange={e=>set("productName",e.target.value)}/>
              </Field>
            </div>

            <div style={S.grid2}>
              <Field label="업무구분" required error={errors.workType}>
                <div style={S.chipGroup}>
                  {WORK_TYPES.map(t=>(
                    <button key={t} style={{...S.chip,...(form.workType===t?S.chipActive:{})}}
                      onClick={()=>set("workType",t)}>{t}</button>
                  ))}
                </div>
                {errors.workType&&<div style={S.errTxt}>필수 선택</div>}
              </Field>
              <Field label="부서명" required error={errors.department}>
                <select style={{...S.input,...(errors.department?S.inputErr:{})}}
                  value={form.department} onChange={e=>set("department",e.target.value)}>
                  <option value="">선택하세요</option>
                  {DEPARTMENTS.map(d=><option key={d}>{d}</option>)}
                </select>
              </Field>
            </div>

            <div style={S.grid2}>
              <Field label="직원명" required error={errors.employeeName}>
                <input style={{...S.input,...(errors.employeeName?S.inputErr:{})}}
                  placeholder="홍길동" value={form.employeeName}
                  onChange={e=>set("employeeName",e.target.value)}/>
              </Field>
              <Field label="직위" required error={errors.position}>
                <select style={{...S.input,...(errors.position?S.inputErr:{})}}
                  value={form.position} onChange={e=>set("position",e.target.value)}>
                  <option value="">선택하세요</option>
                  {POSITIONS.map(p=><option key={p}>{p}</option>)}
                </select>
              </Field>
            </div>

            <div style={S.grid2}>
              <Field label="방문 국가" required error={errors.visitCountry}>
                <input style={{...S.input,...(errors.visitCountry?S.inputErr:{})}}
                  placeholder="예: 독일" value={form.visitCountry}
                  onChange={e=>set("visitCountry",e.target.value)}/>
              </Field>
              <Field label="방문 도시" required error={errors.visitCity}>
                <input style={{...S.input,...(errors.visitCity?S.inputErr:{})}}
                  placeholder="예: 뒤셀도르프" value={form.visitCity}
                  onChange={e=>set("visitCity",e.target.value)}/>
              </Field>
            </div>

            <div style={S.grid2}>
              <Field label="출국일시">
                <DatePicker locale="ko" selected={form.departureDateObj}
                  onChange={d=>set("departureDateObj",d)}
                  showTimeSelect timeFormat="HH:mm" timeIntervals={15}
                  dateFormat="yyyy.MM.dd HH:mm"
                  customInput={<CustomDateInput/>} popperPlacement="bottom-start"/>
              </Field>
              <Field label="귀국일시">
                <DatePicker locale="ko" selected={form.returnDateObj}
                  onChange={d=>set("returnDateObj",d)}
                  showTimeSelect timeFormat="HH:mm" timeIntervals={15}
                  dateFormat="yyyy.MM.dd HH:mm"
                  customInput={<CustomDateInput/>} popperPlacement="bottom-start"/>
              </Field>
            </div>

            <div style={S.grid2}>
              <Field label="작성일">
                <DatePicker locale="ko" selected={form.writeDateObj}
                  onChange={d=>set("writeDateObj",d)}
                  dateFormat="yyyy.MM.dd(eee)"
                  customInput={<CustomDateInput/>} popperPlacement="bottom-start"/>
              </Field>
              <Field label="방문업체" required error={errors.visitCompany}>
                <input style={{...S.input,...(errors.visitCompany?S.inputErr:{})}}
                  placeholder="예: Schuler AG" value={form.visitCompany}
                  onChange={e=>set("visitCompany",e.target.value)}/>
              </Field>
            </div>

            <div style={S.sectionDivider}/>
            <SectionTitle icon="📝" title="업무내용"/>
            <Field label="" required error={errors.content}>
              <textarea rows={6}
                style={{...S.input,...S.textarea,...(errors.content?S.inputErr:{})}}
                placeholder="미팅 결과, 논의 사항, 후속 조치 등 자유롭게 기재해 주세요."
                value={form.content} onChange={e=>set("content",e.target.value)}/>
            </Field>

            <div style={S.sectionDivider}/>
            <SectionTitle icon="📷" title="사진 첨부"/>
            <div style={S.photoGrid}>
              {PHOTO_SLOTS.map((label,i)=>(
                <PhotoSlot key={i} label={label} photo={form.photos[i]}
                  onUpload={e=>handlePhotoUpload(i,e,"photo")}
                  onRemove={()=>removePhoto(i,"photo")}
                  inputRef={el=>photoRefs.current[i]=el}
                  onClick={()=>photoRefs.current[i]?.click()}/>
              ))}
            </div>

            <div style={S.sectionDivider}/>
            <SectionTitle icon="💰" title="비용정산"/>
            <div style={S.costGrid}>
              {COST_ITEMS.map(k=>(
                <Field key={k} label={k}>
                  <div style={{position:"relative"}}>
                    <input type="number" min="0"
                      style={{...S.input,paddingRight:36,textAlign:"right"}}
                      placeholder="0" value={form.costs[k]}
                      onChange={e=>setCost(k,e.target.value)}/>
                    <span style={S.currencyUnit}>원</span>
                  </div>
                </Field>
              ))}
              <div style={S.totalBox}>
                <span style={S.totalLabel}>합계액</span>
                <span style={S.totalValue}>{totalCost.toLocaleString()} 원</span>
              </div>
            </div>

            <div style={S.sectionDivider}/>
            <SectionTitle icon="🧾" title="영수증 첨부"/>
            <div style={S.photoGrid}>
              {RECEIPT_SLOTS.map((label,i)=>(
                <PhotoSlot key={i} label={label} photo={form.receipts[i]}
                  onUpload={e=>handlePhotoUpload(i,e,"receipt")}
                  onRemove={()=>removePhoto(i,"receipt")}
                  inputRef={el=>receiptRefs.current[i]=el}
                  onClick={()=>receiptRefs.current[i]?.click()}/>
              ))}
            </div>

            <div style={S.sectionDivider}/>
            <button
              style={{...S.submitBtn,...(saveStatus==="saving"?{opacity:0.5,cursor:"not-allowed"}:{})}}
              onClick={handleSubmit} disabled={saveStatus==="saving"}>
              {saveStatus==="saving"?"⏳ 저장 중...":"💾 저장 및 Google Sheets 전송"}
            </button>
          </div>
        )}

        {view==="list" && (
          <div style={S.card}>
            <SectionTitle icon="📂" title={`출장 일지 목록 (${logs.length}건)`}/>
            {logs.length===0?(
              <div style={{textAlign:"center",padding:"48px 0"}}>
                <div style={{fontSize:48,marginBottom:12}}>✈️</div>
                <div style={{color:"#64748b",fontSize:14}}>아직 작성된 출장 일지가 없습니다.</div>
                <button style={{...S.submitBtn,marginTop:20,padding:"10px 28px",width:"auto"}}
                  onClick={()=>setView("form")}>첫 일지 작성하기</button>
              </div>
            ):(
              <div style={{display:"flex",flexDirection:"column",gap:10}}>
                {logs.map(log=>(
                  <div key={log.id} style={S.logItem}
                    onClick={()=>{setSelectedLog(log);setView("detail");}}>
                    <div style={{flex:1}}>
                      <div style={{fontSize:11,color:"#38bdf8",fontWeight:700,marginBottom:3}}>
                        {log.writeDate} · {log.workType}
                      </div>
                      <div style={{fontSize:14,fontWeight:700,color:"#f1f5f9",marginBottom:3}}>
                        [{log.visitCountry}/{log.visitCity}] {log.visitCompany}
                      </div>
                      <div style={{fontSize:12,color:"#64748b",marginBottom:4}}>
                        {log.department} · {log.position} {log.employeeName}
                      </div>
                      <div style={{fontSize:12,color:"#94a3b8",lineHeight:1.5}}>
                        {log.content.slice(0,55)}{log.content.length>55?"…":""}
                      </div>
                    </div>
                    <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:5,marginLeft:12}}>
                      <div style={S.costBadge}>💰 {(log.totalCost||0).toLocaleString()}원</div>
                      {log.photos.filter(Boolean).length>0&&
                        <div style={S.infoBadge}>📷 {log.photos.filter(Boolean).length}</div>}
                      <div style={S.sheetsBadge}>✅ Sheets</div>
                      <span style={{fontSize:22,color:"#38bdf8",lineHeight:1}}>›</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {view==="detail" && selectedLog && (
          <div style={S.card}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:20}}>
              <button style={S.backBtn} onClick={()=>setView("list")}>← 목록으로</button>
              <button style={S.deleteBtn} onClick={()=>{
                setLogs(p=>p.filter(l=>l.id!==selectedLog.id));
                setView("list"); setSelectedLog(null);
              }}>🗑 삭제</button>
            </div>
            <SectionTitle icon="📋" title="출장 일지 상세"/>
            <div style={S.detailTable}>
              {[
                ["프로젝트명",selectedLog.projectName],
                ["제품명",selectedLog.productName||"—"],
                ["업무구분",selectedLog.workType],
                ["부서명",selectedLog.department],
                ["직원명",selectedLog.employeeName],
                ["직위",selectedLog.position],
                ["방문 국가",selectedLog.visitCountry],
                ["방문 도시",selectedLog.visitCity],
                ["출국일시",selectedLog.departureDate],
                ["귀국일시",selectedLog.returnDate],
                ["작성일",selectedLog.writeDate],
                ["방문업체",selectedLog.visitCompany],
              ].map(([k,v])=>(
                <div key={k} style={S.detailRow}>
                  <span style={S.detailKey}>{k}</span>
                  <span style={S.detailVal}>{v}</span>
                </div>
              ))}
            </div>
            <div style={{marginTop:20,marginBottom:20}}>
              <div style={S.subLabel}>📝 업무내용</div>
              <div style={S.contentBox}>{selectedLog.content}</div>
            </div>
            {selectedLog.photos.filter(Boolean).length>0&&(
              <div style={{marginBottom:20}}>
                <div style={S.subLabel}>📷 사진 ({selectedLog.photos.filter(Boolean).length}장)</div>
                <div style={S.photoGrid}>
                  {PHOTO_SLOTS.map((label,i)=>selectedLog.photos[i]&&(
                    <div key={i} style={S.detailPhoto}>
                      <img src={selectedLog.photos[i].url} alt={label}
                        style={{width:"100%",aspectRatio:"4/3",objectFit:"cover",display:"block"}}/>
                      <div style={S.photoLabel}>{label}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div style={{marginBottom:20}}>
              <div style={S.subLabel}>💰 비용정산</div>
              <div style={S.costDetailGrid}>
                {COST_ITEMS.map(k=>(
                  <div key={k} style={S.costDetailRow}>
                    <span style={{fontSize:13,color:"#94a3b8"}}>{k}</span>
                    <span style={{fontSize:13,color:"#f1f5f9",fontWeight:600}}>
                      {(parseInt(selectedLog.costs[k])||0).toLocaleString()} 원
                    </span>
                  </div>
                ))}
                <div style={{...S.costDetailRow,borderTop:"1px solid rgba(148,163,184,0.2)",paddingTop:10,marginTop:4}}>
                  <span style={{fontSize:14,color:"#38bdf8",fontWeight:700}}>합계액</span>
                  <span style={{fontSize:14,color:"#38bdf8",fontWeight:700}}>
                    {(selectedLog.totalCost||0).toLocaleString()} 원
                  </span>
                </div>
              </div>
            </div>
            {selectedLog.receipts.filter(Boolean).length>0&&(
              <div style={{marginBottom:20}}>
                <div style={S.subLabel}>🧾 영수증 ({selectedLog.receipts.filter(Boolean).length}장)</div>
                <div style={S.photoGrid}>
                  {RECEIPT_SLOTS.map((label,i)=>selectedLog.receipts[i]&&(
                    <div key={i} style={S.detailPhoto}>
                      <img src={selectedLog.receipts[i].url} alt={label}
                        style={{width:"100%",aspectRatio:"4/3",objectFit:"cover",display:"block"}}/>
                      <div style={S.photoLabel}>{label}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

const CustomDateInput = React.forwardRef(({value, onClick}, ref) => (
  <button onClick={onClick} ref={ref} style={S.dateInput}>
    <span style={{fontSize:14}}>📅</span>
    <span style={{flex:1,textAlign:"left",color:value?"#f1f5f9":"#475569"}}>
      {value || "날짜 선택"}
    </span>
    <span style={{fontSize:11,color:"#38bdf8"}}>▼</span>
  </button>
));

function NavBtn({active,onClick,children}){
  return <button style={{...S.navBtn,...(active?S.navBtnActive:{})}} onClick={onClick}>{children}</button>;
}
function SectionTitle({icon,title}){
  return(
    <div style={S.sectionTitle}>
      <span style={{fontSize:18}}>{icon}</span><span>{title}</span>
    </div>
  );
}
function Field({label,required,error,children}){
  return(
    <div style={S.fieldGroup}>
      {label&&<label style={S.label}>{label}{required&&<span style={{color:"#f87171",marginLeft:3}}>*</span>}</label>}
      {children}
      {error&&<div style={S.errTxt}>{error}</div>}
    </div>
  );
}
function Banner({type,children}){
  const c={
    info:{bg:"rgba(56,189,248,0.12)",border:"rgba(56,189,248,0.3)",color:"#7dd3fc"},
    ok:  {bg:"rgba(34,197,94,0.12)", border:"rgba(34,197,94,0.3)", color:"#86efac"},
    err: {bg:"rgba(239,68,68,0.12)", border:"rgba(239,68,68,0.3)", color:"#fca5a5"},
  }[type];
  return(
    <div style={{borderRadius:8,padding:"12px 16px",fontSize:14,fontWeight:500,
      marginBottom:20,textAlign:"center",
      background:c.bg,border:`1px solid ${c.border}`,color:c.color}}>
      {children}
    </div>
  );
}
function PhotoSlot({label,photo,onUpload,onRemove,inputRef,onClick}){
  return(
    <div>
      <div style={S.photoSlotLabel}>{label}</div>
      {photo?(
        <div style={{position:"relative"}}>
          <img src={photo.url} alt={label}
            style={{width:"100%",aspectRatio:"4/3",objectFit:"cover",borderRadius:6,display:"block"}}/>
          <button style={S.removePhotoBtn} onClick={onRemove}>✕</button>
        </div>
      ):(
        <div style={S.photoPlaceholder} onClick={onClick}>
          <span style={{fontSize:28,color:"#334155"}}>＋</span>
          <span style={{fontSize:11,color:"#475569",marginTop:4}}>사진 추가</span>
        </div>
      )}
      <input ref={inputRef} type="file" accept="image/*" style={{display:"none"}} onChange={onUpload}/>
    </div>
  );
}

const S = {
  root:{minHeight:"100vh",background:"linear-gradient(160deg,#0a0f1e 0%,#0f1f35 50%,#071422 100%)",fontFamily:"'Noto Sans KR','Apple SD Gothic Neo',sans-serif",color:"#f1f5f9"},
  header:{background:"rgba(7,20,34,0.9)",backdropFilter:"blur(16px)",borderBottom:"1px solid rgba(56,189,248,0.1)",position:"sticky",top:0,zIndex:100},
  headerInner:{maxWidth:760,margin:"0 auto",padding:"14px 20px",display:"flex",alignItems:"center",justifyContent:"space-between"},
  brand:{display:"flex",alignItems:"center",gap:12},
  brandMark:{background:"linear-gradient(135deg,#0ea5e9,#38bdf8)",color:"#fff",fontWeight:900,fontSize:14,padding:"4px 8px",borderRadius:6,letterSpacing:"1px"},
  brandTitle:{fontWeight:800,fontSize:16,letterSpacing:"-0.3px",color:"#f0f9ff"},
  brandSub:{fontSize:10,color:"#475569",letterSpacing:"0.6px",marginTop:1},
  navBtn:{display:"flex",alignItems:"center",gap:5,padding:"7px 15px",borderRadius:8,background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.07)",color:"#64748b",fontSize:13,fontWeight:500,cursor:"pointer"},
  navBtnActive:{background:"rgba(56,189,248,0.12)",border:"1px solid rgba(56,189,248,0.35)",color:"#7dd3fc"},
  badge:{background:"#0ea5e9",color:"#fff",borderRadius:10,padding:"1px 7px",fontSize:11,fontWeight:700,marginLeft:4},
  main:{maxWidth:760,margin:"0 auto",padding:"20px 16px 80px"},
  sheetsBanner:{display:"flex",alignItems:"center",gap:12,background:"rgba(34,197,94,0.07)",border:"1px solid rgba(34,197,94,0.18)",borderRadius:10,padding:"11px 16px",marginBottom:16},
  dot:{marginLeft:"auto",width:8,height:8,borderRadius:"50%",background:"#22c55e",boxShadow:"0 0 8px #22c55e"},
  card:{background:"rgba(15,28,48,0.85)",backdropFilter:"blur(20px)",border:"1px solid rgba(56,189,248,0.1)",borderRadius:16,padding:"28px 24px",boxShadow:"0 24px 64px rgba(0,0,0,0.5)"},
  sectionTitle:{display:"flex",alignItems:"center",gap:10,fontSize:15,fontWeight:800,color:"#e0f2fe",marginBottom:20,paddingBottom:12,borderBottom:"1px solid rgba(56,189,248,0.12)"},
  sectionDivider:{height:1,background:"rgba(56,189,248,0.08)",margin:"24px 0"},
  grid2:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16},
  fieldGroup:{marginBottom:16},
  label:{display:"block",fontSize:11,fontWeight:700,color:"#64748b",marginBottom:6,letterSpacing:"0.5px",textTransform:"uppercase"},
  input:{width:"100%",boxSizing:"border-box",background:"rgba(7,20,34,0.7)",border:"1px solid rgba(100,116,139,0.25)",borderRadius:8,padding:"10px 14px",color:"#f1f5f9",fontSize:14,outline:"none",appearance:"none"},
  inputErr:{borderColor:"#ef4444"},
  textarea:{resize:"vertical",lineHeight:1.75},
  errTxt:{color:"#f87171",fontSize:11,marginTop:4},
  chipGroup:{display:"flex",flexWrap:"wrap",gap:7},
  chip:{padding:"6px 14px",borderRadius:20,border:"1px solid rgba(100,116,139,0.25)",background:"rgba(7,20,34,0.5)",color:"#64748b",fontSize:13,fontWeight:500,cursor:"pointer"},
  chipActive:{background:"rgba(14,165,233,0.18)",border:"1px solid rgba(14,165,233,0.5)",color:"#38bdf8",fontWeight:700},
  dateInput:{width:"100%",boxSizing:"border-box",display:"flex",alignItems:"center",gap:8,background:"rgba(7,20,34,0.7)",border:"1px solid rgba(100,116,139,0.25)",borderRadius:8,padding:"10px 14px",color:"#f1f5f9",fontSize:14,cursor:"pointer",textAlign:"left"},
  photoGrid:{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12},
  photoSlotLabel:{fontSize:11,fontWeight:600,color:"#64748b",marginBottom:6,letterSpacing:"0.3px"},
  photoPlaceholder:{background:"rgba(7,20,34,0.6)",border:"2px dashed rgba(100,116,139,0.2)",borderRadius:8,aspectRatio:"4/3",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",cursor:"pointer"},
  removePhotoBtn:{position:"absolute",top:5,right:5,background:"rgba(0,0,0,0.75)",color:"#fff",border:"none",borderRadius:"50%",width:20,height:20,fontSize:11,cursor:"pointer",lineHeight:1},
  costGrid:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12},
  currencyUnit:{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",fontSize:12,color:"#64748b",pointerEvents:"none"},
  totalBox:{gridColumn:"1/-1",display:"flex",alignItems:"center",justifyContent:"space-between",background:"rgba(14,165,233,0.1)",border:"1px solid rgba(14,165,233,0.25)",borderRadius:10,padding:"14px 18px"},
  totalLabel:{fontSize:14,fontWeight:700,color:"#7dd3fc"},
  totalValue:{fontSize:18,fontWeight:800,color:"#38bdf8"},
  submitBtn:{width:"100%",marginTop:4,background:"linear-gradient(135deg,#0ea5e9,#0284c7)",border:"none",borderRadius:10,padding:"14px",color:"#fff",fontSize:15,fontWeight:700,cursor:"pointer",boxShadow:"0 4px 24px rgba(14,165,233,0.35)"},
  logItem:{display:"flex",alignItems:"flex-start",justifyContent:"space-between",background:"rgba(7,20,34,0.6)",border:"1px solid rgba(56,189,248,0.08)",borderRadius:10,padding:"15px 16px",cursor:"pointer"},
  costBadge:{fontSize:11,color:"#fbbf24",background:"rgba(251,191,36,0.1)",padding:"2px 8px",borderRadius:10,fontWeight:600},
  infoBadge:{fontSize:11,color:"#94a3b8",background:"rgba(100,116,139,0.12)",padding:"2px 8px",borderRadius:10},
  sheetsBadge:{fontSize:10,color:"#4ade80",background:"rgba(34,197,94,0.1)",padding:"2px 8px",borderRadius:10},
  backBtn:{background:"transparent",border:"1px solid rgba(100,116,139,0.25)",color:"#94a3b8",borderRadius:8,padding:"7px 14px",fontSize:13,cursor:"pointer"},
  deleteBtn:{background:"rgba(239,68,68,0.08)",border:"1px solid rgba(239,68,68,0.2)",color:"#f87171",borderRadius:8,padding:"7px 14px",fontSize:13,cursor:"pointer"},
  detailTable:{background:"rgba(7,20,34,0.5)",borderRadius:10,overflow:"hidden",marginBottom:4},
  detailRow:{display:"flex",borderBottom:"1px solid rgba(56,189,248,0.07)"},
  detailKey:{fontSize:12,color:"#64748b",fontWeight:600,width:90,flexShrink:0,padding:"10px 14px",background:"rgba(14,165,233,0.05)"},
  detailVal:{fontSize:13,color:"#e2e8f0",padding:"10px 14px",flex:1},
  subLabel:{fontSize:12,fontWeight:700,color:"#64748b",letterSpacing:"0.5px",textTransform:"uppercase",marginBottom:10},
  contentBox:{background:"rgba(7,20,34,0.5)",borderRadius:10,padding:16,fontSize:14,color:"#cbd5e1",lineHeight:1.85,whiteSpace:"pre-wrap"},
  detailPhoto:{borderRadius:8,overflow:"hidden",border:"1px solid rgba(56,189,248,0.1)"},
  photoLabel:{fontSize:11,color:"#64748b",padding:"5px 10px",background:"rgba(7,20,34,0.7)"},
  costDetailGrid:{background:"rgba(7,20,34,0.5)",borderRadius:10,padding:"14px 16px",display:"flex",flexDirection:"column",gap:10},
  costDetailRow:{display:"flex",justifyContent:"space-between",alignItems:"center"},
};

const DATEPICKER_CSS = `
  .react-datepicker {
    background:#0f1f35 !important;
    border:1px solid rgba(56,189,248,0.2) !important;
    border-radius:12px !important;
    font-family:'Noto Sans KR',sans-serif !important;
    box-shadow:0 16px 48px rgba(0,0,0,0.6) !important;
    color:#f1f5f9 !important;
  }
  .react-datepicker__header {
    background:rgba(14,165,233,0.12) !important;
    border-bottom:1px solid rgba(56,189,248,0.15) !important;
    border-radius:12px 12px 0 0 !important;
  }
  .react-datepicker__current-month,
  .react-datepicker__day-name,
  .react-datepicker-time__header {
    color:#7dd3fc !important; font-weight:700 !important;
  }
  .react-datepicker__day { color:#cbd5e1 !important; border-radius:6px !important; }
  .react-datepicker__day:hover { background:rgba(14,165,233,0.25) !important; color:#fff !important; }
  .react-datepicker__day--selected,
  .react-datepicker__day--keyboard-selected {
    background:#0ea5e9 !important; color:#fff !important; font-weight:700 !important;
  }
  .react-datepicker__day--outside-month { color:#334155 !important; }
  .react-datepicker__navigation-icon::before { border-color:#38bdf8 !important; }
  .react-datepicker__time-container { border-left:1px solid rgba(56,189,248,0.15) !important; }
  .react-datepicker__time { background:#0f1f35 !important; }
  .react-datepicker__time-list-item { color:#94a3b8 !important; }
  .react-datepicker__time-list-item:hover { background:rgba(14,165,233,0.2) !important; color:#fff !important; }
  .react-datepicker__time-list-item--selected { background:#0ea5e9 !important; color:#fff !important; font-weight:700 !important; }
  .react-datepicker__triangle { display:none !important; }
`;
