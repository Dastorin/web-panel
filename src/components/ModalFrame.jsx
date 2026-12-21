export const inputStyle={width:'100%',padding:8,boxSizing:'border-box',border:'1px solid #999',borderRadius:3,fontSize:14};
export const rowStyle={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12};
export const primaryStyle={padding:'10px 18px',background:'#4CAF50',color:'white',border:0,borderRadius:4,cursor:'pointer',fontSize:14};
export const secondaryStyle={padding:'10px 18px',background:'#fff',border:'1px solid #ccc',borderRadius:4,cursor:'pointer'};
export const formStyle={display:'flex',flexDirection:'column',gap:14};
export const actionsStyle={display:'flex',justifyContent:'flex-end',gap:10,marginTop:8};
export function Field({label,children}) {return <label style={{display:'block',fontSize:13}}><span style={{display:'block',marginBottom:5}}>{label}</span>{children}</label>;}
export function ErrorText({error}) { return error ? <div role="alert" style={{background:'#ffebee',color:'#b71c1c',padding:10,borderRadius:4,fontSize:14,overflowWrap:'anywhere'}}>{error}</div>:null;}
export default function ModalFrame({title,children,width=620}) {
  return <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.5)',display:'flex',justifyContent:'center',alignItems:'center',zIndex:100,padding:12,boxSizing:'border-box'}}>
    <div role="dialog" aria-modal="true" aria-label={title} style={{background:'#fff',padding:25,borderRadius:8,width,maxWidth:'100%',maxHeight:'90vh',overflowY:'auto',boxSizing:'border-box'}}>
      <h3 style={{margin:'0 0 18px'}}>{title}</h3>{children}
    </div>
  </div>;
}
