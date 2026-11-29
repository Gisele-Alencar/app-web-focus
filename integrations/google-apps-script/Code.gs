const SHEET_NAME = 'Submissoes';
const HEADERS = [
  'ID',
  'Data',
  'Participante',
  'E-mail',
  'Equipe',
  'Projeto',
  'GitHub',
  'Demonstracao',
  'Descricao',
  'Status',
  'Avaliacao',
  'Feedback',
];
const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function setupSheet() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME)
    || SpreadsheetApp.getActiveSpreadsheet().insertSheet(SHEET_NAME);
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  sheet.setFrozenRows(1);
  if (sheet.getRange('A2:L2').getValues()[0].every(function (value) { return value === ''; })) {
    sheet.autoResizeColumns(1, HEADERS.length);
  }
  return sheet;
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({ ok: true, service: 'Focus Comunidade submissions' });
}

function doPost(request) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const payload = JSON.parse(request.postData.contents);
    if (payload.images === undefined) {
      payload.images = [];
    }
    const errors = validatePayload(payload);
    if (errors.length) {
      return jsonResponse({ ok: false, error: errors.join(' ') });
    }

    let demonstrationLinks;
    try {
      demonstrationLinks = saveImages(payload.images, payload.participantName);
    } catch (error) {
      console.error('Private Drive image save failed: ' + (error && error.name ? error.name : 'UnknownError'));
      return jsonResponse({
        ok: false,
        error: 'Nao foi possivel salvar as imagens privadas no Drive. Verifique o acesso do Apps Script a pasta de destino.',
      });
    }

    const id = Utilities.getUuid();
    const date = new Date();

    try {
      const sheet = setupSheet();
      sheet.appendRow([
        id,
        date,
        payload.participantName.trim(),
        payload.email.trim(),
        payload.team.trim(),
        payload.project.trim(),
        payload.githubUrl.trim(),
        demonstrationLinks.join(', '),
        payload.description.trim(),
        'Recebido',
        '',
        '',
      ]);
    } catch (error) {
      console.error('Submission sheet write failed: ' + (error && error.name ? error.name : 'UnknownError'));
      return jsonResponse({
        ok: false,
        error: 'Nao foi possivel registrar a submissao na planilha. Verifique o acesso do Apps Script a planilha.',
      });
    }

    return jsonResponse({ ok: true, id: id });
  } catch (error) {
    console.error('Submission processing failed: ' + (error && error.name ? error.name : 'UnknownError'));
    return jsonResponse({
      ok: false,
      error: 'Falha ao salvar a submissao. Verifique as autorizacoes do Apps Script para a planilha e para o Drive; os arquivos sao mantidos privados.',
    });
  } finally {
    lock.releaseLock();
  }
}

function validatePayload(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return ['Dados da submissao invalidos.'];
  }
  if (!payload.participantName || !payload.participantName.trim()) errors.push('Informe o participante.');
  if (!payload.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email.trim())) errors.push('E-mail invalido.');
  if (!payload.team || !payload.team.trim()) errors.push('Equipe obrigatoria.');
  if (!payload.project || !payload.project.trim()) errors.push('Projeto obrigatorio.');
  if (!payload.githubUrl || !/^https:\/\/github\.com\/[^/\s]+\/[^/\s#?]+\/?$/i.test(payload.githubUrl.trim())) {
    errors.push('GitHub invalido.');
  }
  if (!payload.description || !payload.description.trim()) errors.push('Descricao obrigatoria.');
  if (!Array.isArray(payload.images)) {
    errors.push('Imagens deve ser uma lista.');
  } else if (payload.images.length > MAX_IMAGES) {
    errors.push('Envie no maximo tres imagens.');
  }
  if (Array.isArray(payload.images)) {
    payload.images.forEach(function (image, index) {
      if (!image || typeof image !== 'object' || !image.data || ALLOWED_IMAGE_TYPES.indexOf(image.type) === -1) {
        errors.push('Imagem ' + (index + 1) + ': formato ou conteudo invalido.');
        return;
      }
      if (Utilities.base64Decode(image.data).length > MAX_IMAGE_BYTES) {
        errors.push('Imagem ' + (index + 1) + ': excede o limite de 2 MB.');
      }
    });
  }
  return errors;
}

function getOrCreateFolder() {
  const folders = DriveApp.getFoldersByName('Focus Comunidade - Submissoes');
  return folders.hasNext() ? folders.next() : DriveApp.createFolder('Focus Comunidade - Submissoes');
}

function saveImages(images, participantName) {
  if (!images.length) return [];
  const folder = getOrCreateFolder();
  return images.map(function (image, index) {
    const safeName = String(image.name || ('imagem-' + (index + 1)))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 100);
    const blob = Utilities.newBlob(
      Utilities.base64Decode(image.data),
      image.type,
      safeName
    );
    const file = folder.createFile(blob);
    file.setDescription('Submissao de ' + participantName);
    return file.getUrl();
  });
}
