const $ = id => document.getElementById(id);
const form = $('authForm');
const nameField = $('nameField');
const nameInput = $('fullName');
const emailInput = $('email');
const passwordInput = $('password');
const message = $('formMessage');
const submitButton = $('submitButton');
let mode = 'login';

const loginState = new URLSearchParams(location.search).get('login');
const loginNotices = {
  required: 'Entre na sua conta para abrir o editor.',
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  'session-error': 'Não foi possível validar sua sessão. Entre novamente.',
  logout: 'Você saiu da sua conta.'
};
if (loginNotices[loginState]) {
  message.textContent = loginNotices[loginState];
  message.classList.add('notice');
}

function setMode(next) {
  mode = next;
  const registering = mode === 'register';
  $('loginTab').classList.toggle('active', !registering);
  $('registerTab').classList.toggle('active', registering);
  $('loginTab').setAttribute('aria-selected', String(!registering));
  $('registerTab').setAttribute('aria-selected', String(registering));
  nameField.hidden = !registering;
  nameInput.required = registering;
  passwordInput.autocomplete = registering ? 'new-password' : 'current-password';
  $('formTitle').textContent = registering ? 'Crie sua conta' : 'Entre na sua conta';
  $('formDescription').textContent = registering ? 'Preencha seus dados para começar.' : 'Acesse seu espaço de trabalho.';
  submitButton.textContent = registering ? 'Criar conta e entrar' : 'Entrar';
  $('privacyNote').textContent = registering
    ? 'Sua conta será ativada na hora. Não enviamos e-mail de confirmação.'
    : 'Use o e-mail e a senha cadastrados para acessar seus documentos.';
  message.textContent = '';
  message.className = 'form-message';
}

$('loginTab').addEventListener('click', () => setMode('login'));
$('registerTab').addEventListener('click', () => setMode('register'));

form.addEventListener('submit', async event => {
  event.preventDefault();
  message.textContent = '';
  message.className = 'form-message';
  if (!form.reportValidity()) return;

  const payload = {
    email: emailInput.value.trim(),
    password: passwordInput.value,
    fullName: nameInput.value.trim()
  };
  submitButton.disabled = true;
  submitButton.textContent = mode === 'register' ? 'Criando conta…' : 'Entrando…';

  try {
    const response = await fetch(mode === 'register' ? '/email/register' : '/email/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'same-origin'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Não foi possível acessar sua conta.');
    message.textContent = 'Acesso confirmado. Abrindo seu espaço de trabalho…';
    message.classList.add('success');
    location.replace('/editor');
  } catch (error) {
    message.textContent = error.message || 'Falha ao acessar. Tente novamente.';
    submitButton.disabled = false;
    submitButton.textContent = mode === 'register' ? 'Criar conta e entrar' : 'Entrar';
  }
});

fetch('/me', { cache: 'no-store', credentials: 'same-origin' })
  .then(response => response.json())
  .then(data => {
    if (!data.email) return;
    message.textContent = 'Você já está conectado. ';
    message.className = 'form-message notice';
    const link = document.createElement('a');
    link.href = '/editor';
    link.textContent = 'Abrir editor';
    link.style.color = 'inherit';
    link.style.fontWeight = '800';
    link.style.textDecoration = 'underline';
    message.append(link);
  })
  .catch(() => {});
