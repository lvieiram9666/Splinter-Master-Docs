const login=document.getElementById('loginLink');
const actions=['headerCta','heroCta','bottomCta'].map(id=>document.getElementById(id)).filter(Boolean);
try{
 const response=await fetch('/me',{cache:'no-store'});
 const data=await response.json();
 if(data.email){
  login.textContent='Minha conta';
  login.href='/editor';
  for(const link of actions){link.textContent='Abrir meu workspace →';link.href='/editor';}
 }
}catch{}
const params=new URLSearchParams(location.search);
const error=params.get('erro'),loginState=params.get('login');
const notice=error==='google'?'O login Google ainda não foi configurado neste ambiente.':error==='login'?'Não foi possível concluir o login. Tente novamente.':loginState==='required'?'Entre com sua conta Google para acessar o editor.':loginState==='expired'?'Sua sessão expirou. Entre novamente para continuar.':'';
if(notice){
 const box=document.createElement('div');
 box.className='login-notice';box.setAttribute('role','alert');box.textContent=notice;
 document.body.prepend(box);
}