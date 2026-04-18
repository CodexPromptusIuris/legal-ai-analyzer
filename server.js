import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, '../frontend');
const templatesDir = path.resolve(__dirname, '../legal-pack/templates');

const app = express();
app.use(express.json());
app.use(express.static(frontendDir));

const db = {
  tenant: {
    name: 'VibeCodingChile SpA',
    legalName: 'VibeCodingChile SpA',
    rut: '76.123.456-7',
    address: 'Santiago, Chile',
    email: 'contacto@vibecodingchile.cl'
  },
  policyVersion: 'v1.0.0',
  consents: [],
  privacyRequests: [
    {
      id: cryptoRandomId(),
      email: 'cliente1@demo.cl',
      type: 'Acceso',
      status: 'Pendiente',
      submittedAt: '2026-04-10',
      dueAt: '2026-05-02'
    },
    {
      id: cryptoRandomId(),
      email: 'cliente2@demo.cl',
      type: 'Cancelación',
      status: 'En revisión',
      submittedAt: '2026-04-12',
      dueAt: '2026-05-05'
    }
  ],
  processingActivities: [
    {
      id: cryptoRandomId(),
      name: 'Atención de consultas jurídicas',
      legalBasis: 'Consentimiento',
      riskLevel: 'Medio',
      retentionPeriod: '24 meses',
      categories: ['Nombre', 'Email', 'Consulta']
    },
    {
      id: cryptoRandomId(),
      name: 'Email marketing opcional',
      legalBasis: 'Consentimiento',
      riskLevel: 'Bajo',
      retentionPeriod: '12 meses',
      categories: ['Email']
    }
  ],
  vendors: [
    {
      id: cryptoRandomId(),
      name: 'OpenAI',
      country: 'Estados Unidos',
      hasDpa: false,
      internationalTransfer: true
    },
    {
      id: cryptoRandomId(),
      name: 'AWS',
      country: 'Brasil / Estados Unidos',
      hasDpa: true,
      internationalTransfer: true
    }
  ],
  incidents: [
    {
      id: cryptoRandomId(),
      title: 'Acceso no autorizado a panel demo',
      severity: 'Media',
      status: 'Abierto',
      detectedAt: '2026-04-13T10:30:00'
    }
  ],
  generatedDocuments: []
};

function cryptoRandomId() {
  return Math.random().toString(36).slice(2, 10);
}

function scoreCompliance() {
  const vendorCoverage = db.vendors.length ? Math.round((db.vendors.filter(v => v.hasDpa).length / db.vendors.length) * 100) : 0;
  const consentCoverage = db.consents.length ? 100 : 45;
  const avg = Math.round((vendorCoverage + consentCoverage + 70) / 3);
  return {
    globalScore: avg,
    consents: db.consents.length,
    privacyRequests: db.privacyRequests.length,
    incidents: db.incidents.length,
    vendorsWithoutDpa: db.vendors.filter(v => !v.hasDpa).length,
    transfers: db.vendors.filter(v => v.internationalTransfer).length
  };
}

function renderTemplate(templateName, data) {
  const filePath = path.join(templatesDir, templateName);
  let text = fs.readFileSync(filePath, 'utf8');
  text = text.replace(/{{company\.legal_name}}/g, data.company.legal_name);
  text = text.replace(/{{company\.rut}}/g, data.company.rut);
  text = text.replace(/{{company\.address}}/g, data.company.address);
  text = text.replace(/{{company\.email}}/g, data.company.email);
  text = text.replace(/{{service\.service_name}}/g, data.service.service_name);
  text = text.replace(/{{legal_basis}}/g, data.legal_basis || 'consentimiento del titular');
  text = text.replace(/{{#if service\.international_transfer}}([\s\S]*?){{else}}([\s\S]*?){{\/if}}/g, data.service.international_transfer ? '$1' : '$2');
  text = text.replace(/{{#if service\.allows_marketing}}([\s\S]*?){{\/if}}/g, data.service.allows_marketing ? '$1' : '');
  text = text.replace(/{{#each purposes}}([\s\S]*?){{\/each}}/g, (_, itemTpl) => {
    return (data.purposes || []).map(p => itemTpl.replace(/{{this}}/g, p)).join('');
  });
  return text.trim();
}

function detectSensitive(text) {
  const patterns = ['salud', 'biometr', 'relig', 'ideolog', 'vida sexual', 'sindicat', 'menor de edad'];
  return patterns.some(p => text.toLowerCase().includes(p));
}

function answerChat(message) {
  const lower = message.toLowerCase();
  if (detectSensitive(message)) {
    return {
      answer: 'Detecté posible referencia a datos sensibles. Reformula tu consulta sin incluir antecedentes personales sensibles. Este demo solo entrega orientación general.',
      citations: ['Ley 21.719, reglas especiales sobre datos sensibles'],
      risk: 'alto'
    };
  }
  if (lower.includes('consent') || lower.includes('marketing')) {
    return {
      answer: 'Para marketing directo, la práctica segura es contar con consentimiento separado, informado y verificable, además de un mecanismo simple de oposición o baja.',
      citations: ['Ley 21.719, bases de legitimación', 'Ley 21.719, derechos del titular'],
      risk: 'medio'
    };
  }
  if (lower.includes('derecho') || lower.includes('acceso') || lower.includes('cancel')) {
    return {
      answer: 'El titular puede ejercer, entre otros, derechos de acceso, rectificación, cancelación, oposición y portabilidad. La organización debe contar con un canal claro y trazable para gestionarlos.',
      citations: ['Ley 21.719, derechos de los titulares'],
      risk: 'medio'
    };
  }
  if (lower.includes('brecha') || lower.includes('incidente')) {
    return {
      answer: 'Ante una brecha de seguridad debes registrar el incidente, contenerlo, evaluar su impacto y analizar si corresponde notificar a la autoridad y a los titulares afectados dentro del marco legal aplicable.',
      citations: ['Ley 21.719, notificación de brechas de seguridad'],
      risk: 'alto'
    };
  }
  return {
    answer: 'Este demo entrega orientación jurídica chilena general. Para un caso concreto conviene identificar finalidad, base de legitimación, categorías de datos, encargados, transferencias y medidas de seguridad.',
    citations: ['Ley 21.719, principios y obligaciones del responsable'],
    risk: 'bajo'
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'vibecodingchile-legal-os-demo' });
});

app.get('/api/overview', (_req, res) => {
  res.json(scoreCompliance());
});

app.get('/api/consents', (_req, res) => res.json(db.consents));
app.post('/api/consents', (req, res) => {
  const item = {
    id: cryptoRandomId(),
    name: req.body.name || 'Sin nombre',
    email: req.body.email || '',
    legalQueryResponse: !!req.body.legalQueryResponse,
    marketing: !!req.body.marketing,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || 'unknown',
    policyVersion: db.policyVersion,
    createdAt: new Date().toISOString()
  };
  db.consents.unshift(item);
  res.json({ ok: true, item });
});

app.get('/api/privacy-requests', (_req, res) => res.json(db.privacyRequests));
app.get('/api/processing-activities', (_req, res) => res.json(db.processingActivities));
app.get('/api/vendors', (_req, res) => res.json(db.vendors));
app.get('/api/incidents', (_req, res) => res.json(db.incidents));

app.post('/api/documents/generate', (req, res) => {
  const type = req.body.type || 'privacy-policy';
  const templateMap = {
    'privacy-policy': 'privacy-policy.hbs',
    'terms': 'terms.hbs',
    'consent-clause': 'consent-clause.hbs',
    'dpa': 'dpa.hbs',
    'arco-procedure': 'arco-procedure.hbs',
    'breach-protocol': 'breach-protocol.hbs',
    'internal-policy': 'internal-policy.hbs'
  };
  const templateName = templateMap[type];
  if (!templateName) {
    return res.status(400).json({ ok: false, error: 'Tipo de documento no soportado en demo.' });
  }
  const payload = {
    company: {
      legal_name: db.tenant.legalName,
      rut: db.tenant.rut,
      address: db.tenant.address,
      email: db.tenant.email
    },
    service: {
      service_name: 'Chatbot Jurídico Chileno',
      international_transfer: true,
      allows_marketing: true
    },
    legal_basis: 'consentimiento del titular y medidas precontractuales',
    purposes: ['Responder consultas jurídicas', 'Gestionar contacto con usuarios', 'Enviar contenido legal opcional']
  };
  const content = renderTemplate(templateName, payload);
  const item = {
    id: cryptoRandomId(),
    type,
    createdAt: new Date().toISOString(),
    content
  };
  db.generatedDocuments.unshift(item);
  res.json({ ok: true, item });
});

app.get('/api/documents', (_req, res) => res.json(db.generatedDocuments));

app.post('/api/chat', (req, res) => {
  const message = req.body.message || '';
  res.json(answerChat(message));
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`Demo running on http://localhost:${port}`);
});
