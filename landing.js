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
if(location.search.includes('erro=login')) {
 const note=document.createElement('div');
 note.className='login-notice';
 note.textContent='Não foi possível concluir o login. Tente novamente.';
 document.body.prepend(note);
}