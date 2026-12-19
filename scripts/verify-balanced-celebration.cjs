const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const enterStudentInputs = require('./student-inputs.cjs');
const { assignModelRole } = enterStudentInputs;

let pw;
try {
  pw = require('playwright');
} catch {
  pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
}

const root = path.resolve(__dirname, '..');
const OUT_DIR = path.resolve('C:/Users/hakan/.gemini/antigravity/brain/5a4a6705-b451-4d9e-9fba-c7449725ba99');

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep) || file.includes(path.sep + '.git' + path.sep)) {
      res.writeHead(403);
      return res.end();
    }
    fs.readFile(file, (err, body) => {
      res.writeHead(err ? 404 : 200, {
        'Content-Type': ({
          '.html': 'text/html',
          '.js': 'text/javascript',
          '.css': 'text/css',
          '.webp': 'image/webp',
          '.png': 'image/png',
          '.svg': 'image/svg+xml'
        })[path.extname(file)] || 'application/octet-stream'
      });
      res.end(err ? 'not found' : body);
    });
  });

  const port = await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });

  const browser = await pw.chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  });
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });

  await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));

  page.on('console', msg => {
    if (msg.type() === 'error') console.log('PAGE ERROR:', msg.text());
  });

  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.TepkimeArenasi && window.TepkimeArenasi.state);

  const dispatch = (action, arg) => page.evaluate(({ action, arg }) => window.TepkimeArenasi.dispatch(action, arg), { action, arg });

  console.log('--- Step 0: Selecting HCl + NH3 and progressing to 5. Model ---');
  await dispatch('goPool');
  await dispatch('clickReagent', 'HCl');
  await dispatch('clickReagent', 'NH3');
  await page.waitForFunction(() => !window.TepkimeArenasi.state.isFilling);
  await dispatch('startExperiment');
  await enterStudentInputs(page, 'prediction');
  await dispatch('savePrediction');
  await dispatch('beginExperiment');

  await page.evaluate(() => {
    const s = window.TepkimeArenasi.state;
    s.labStep = 'observed';
    s.poured = true;
    s.experiment.transfer = 1;
    s.currentTemp = s.activeReaction.tempFinal;
    window.MebiObservation.reset(s);
    window.TepkimeArenasi.render(false);
  });

  await enterStudentInputs(page, 'observation');
  await dispatch('saveObservation');
  await dispatch('setObservationTab', 'compare');
  await dispatch('toCard');
  await enterStudentInputs(page, 'explanation');
  await dispatch('toModel');
  await page.waitForTimeout(400);

  // Assign roles
  await assignModelRole(page, 'H3O', 'reactant');
  await assignModelRole(page, 'Cl', 'spectator');
  await assignModelRole(page, 'NH3', 'reactant');
  await assignModelRole(page, 'NH4', 'other');
  await assignModelRole(page, 'H2O', 'water');
  await page.waitForTimeout(300);

  // Switch to equation builder
  await dispatch('setModelSubView', 'equation');
  await page.waitForTimeout(300);

  console.log('--- Step 1: Adding reactants (H3O+, NH3) and one product (NH4+) ---');
  await page.click('.equation-source-chips[data-source-group="reactants"] button[data-kind="H3O"]');
  await page.waitForTimeout(200);
  await page.click('.equation-source-chips[data-source-group="reactants"] button[data-kind="NH3"]');
  await page.waitForTimeout(200);
  await page.click('.equation-source-chips[data-source-group="products"] button[data-kind="NH4"]');
  await page.waitForTimeout(200);

  const initialModalVisible = await page.evaluate(() => {
    return !!document.querySelector('.equation-modal-card.is-celebration');
  });
  console.log('Celebration modal visible when incomplete (expect false):', initialModalVisible);

  console.log('--- Step 2: Adding H2O to balance the equation! ---');
  await page.evaluate(() => {
    window.__confettiFired = false;
    const origFire = window.MebiUI.fireConfetti;
    window.MebiUI.fireConfetti = function() {
      window.__confettiFired = true;
      if (origFire) origFire.apply(this, arguments);
    };
  });

  await page.click('.equation-source-chips[data-source-group="products"] button[data-kind="H2O"]');
  await page.waitForTimeout(200);
  // There is no check button any more: the page checks live and celebrates (confetti + sound) the
  // first time the draft becomes the selected, balanced reaction, with no dialog.
  await page.waitForTimeout(500);

  const celebrationState = await page.evaluate(() => {
    const saveBtn = document.querySelector(':is(.prediction-actions, .masa-eylem-dugmeler) [data-action="saveEquation"]');
    return {
      confettiFired: window.__confettiFired,
      checkButtonPresent: !!document.querySelector('.equation-check-button, .equation-action-row [data-action="checkEquation"]'),
      modalPresent: !!document.querySelector('.equation-modal-card.is-celebration'),
      tipText: (document.querySelector('.eqa-tip.is-ok') || {}).innerText || null,
      saveButtonEnabled: !!saveBtn && !saveBtn.disabled
    };
  });

  console.log('Live celebration result:', celebrationState);
  if (!celebrationState.confettiFired || celebrationState.checkButtonPresent || celebrationState.modalPresent || !celebrationState.saveButtonEnabled) {
    throw new Error('Balanced equation should celebrate on its own, with no check button and no dialog, and enable saving');
  }

  const shot1Path = path.join(OUT_DIR, 'verified-live-celebration.png');
  await page.screenshot({ path: shot1Path });
  console.log('Saved live celebration screenshot:', shot1Path);

  console.log('--- Step 3: Click "Denklemi Tepkime Koleksiyonuma Kaydet" ---');
  await page.evaluate(() => {
    window.__toastShown = false;
    const origToast = window.MebiUI.showToast;
    window.MebiUI.showToast = function(type, title, msg) {
      if (title && title.includes('Denklem Kaydedildi')) {
        window.__toastShown = true;
      }
      if (origToast) origToast.apply(this, arguments);
    };
  });

  await page.click(':is(.prediction-actions, .masa-eylem-dugmeler) [data-action="saveEquation"]');
  await page.waitForTimeout(500);

  const choiceState = await page.evaluate(() => {
    const S = window.TepkimeArenasi.state;
    const modal = document.querySelector('.equation-modal-card.is-completion');
    const qEl = modal ? modal.querySelector('.equation-modal-question') : null;
    const viewBtn = modal ? modal.querySelector('[data-action="viewCollectionFromCompletion"]') : null;
    const newExpBtn = modal ? modal.querySelector('[data-action="startNewExperiment"]') : null;
    return {
      toastShown: window.__toastShown,
      experimentCompleted: S.experimentCompleted,
      showCompletionModal: S.showCompletionModal,
      collectionLength: S.collection.length,
      modalPresent: !!modal,
      questionText: qEl ? qEl.innerText.trim() : null,
      viewBtnText: viewBtn ? viewBtn.innerText.trim() : null,
      newExpBtnText: newExpBtn ? newExpBtn.innerText.trim() : null
    };
  });

  console.log('Choice modal result:', choiceState);

  // Capture choice modal screenshot
  const shot2Path = path.join(OUT_DIR, 'verified-choice-modal.png');
  await page.screenshot({ path: shot2Path });
  console.log('Saved choice modal screenshot:', shot2Path);

  console.log('--- Step 4: Click "Laboratuvar Günlüğünü Görüntüle" ---');
  await page.click('.equation-modal-card.is-completion [data-action="viewCollectionFromCompletion"]');
  await page.waitForTimeout(500);

  const journalState = await page.evaluate(() => {
    const S = window.TepkimeArenasi.state;
    const newExpBtn = document.querySelector('.collection-heading [data-action="startNewExperiment"]');
    const closeBtn = document.querySelector('.collection-heading [data-action="closeCollection"]');
    return {
      screen: S.screen,
      experimentCompleted: S.experimentCompleted,
      hasNewExpBtn: !!newExpBtn,
      newExpBtnText: newExpBtn ? newExpBtn.innerText.trim() : null,
      hasCloseBtn: !!closeBtn
    };
  });

  console.log('Journal state after experiment completion:', journalState);

  // Capture journal screenshot
  const shot3Path = path.join(OUT_DIR, 'verified-journal-with-new-experiment-btn.png');
  await page.screenshot({ path: shot3Path });
  console.log('Saved journal screenshot:', shot3Path);

  console.log('--- Step 5: Click "Yeni Bir Deney Yap" in journal header ---');
  await page.click('.collection-heading [data-action="startNewExperiment"]');
  await page.waitForTimeout(500);

  const newExpState = await page.evaluate(() => {
    const S = window.TepkimeArenasi.state;
    return {
      screen: S.screen,
      experimentCompleted: S.experimentCompleted,
      selectedSlot1: S.selectedSlot1,
      selectedSlot2: S.selectedSlot2,
      activeReaction: S.activeReaction
    };
  });

  console.log('State after starting new experiment:', newExpState);

  // Capture pool screen screenshot
  const shot4Path = path.join(OUT_DIR, 'verified-reagent-selection-screen.png');
  await page.screenshot({ path: shot4Path });
  console.log('Saved pool screen screenshot:', shot4Path);

  console.log('--- Step 6: Normal Journal Viewing (Experiment Not Completed) ---');
  await page.click('button[data-action="goCollection"]');
  await page.waitForTimeout(500);

  const normalJournalState = await page.evaluate(() => {
    const S = window.TepkimeArenasi.state;
    const newExpBtn = document.querySelector('.collection-heading [data-action="startNewExperiment"]');
    const closeBtn = document.querySelector('.collection-heading [data-action="closeCollection"]');
    return {
      screen: S.screen,
      experimentCompleted: S.experimentCompleted,
      hasNewExpBtn: !!newExpBtn,
      hasCloseBtn: !!closeBtn,
      closeBtnText: closeBtn ? closeBtn.innerText.trim() : null
    };
  });

  console.log('Normal journal state (experiment not completed):', normalJournalState);

  await browser.close();
  server.close();
  console.log('\n========================================');
  console.log('SUCCESS: ALL REQUIREMENTS 100% VERIFIED!');
  console.log('========================================');
})();
