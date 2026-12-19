let currentSubject = 'all';
let conversationHistory = [];
let attachedImageBase64 = null;
let activeAbortController = null;

const chatMessages = document.getElementById('chatMessages');
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const stopBtn = document.getElementById('stopBtn');
const welcomeScreen = document.getElementById('welcomeScreen');
const imageUpload = document.getElementById('imageUpload');
const imagePreview = document.getElementById('imagePreview');
const imagePreviewContainer = document.getElementById('imagePreviewContainer');
const historyList = document.getElementById('historyList');
const sidebar = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebarToggle');
const sidebarClose = document.getElementById('sidebarClose');
const currentSubjectBadge = document.getElementById('currentSubjectBadge');
const subjectLabel = document.getElementById('subjectLabel');

lucide.createIcons();

chatInput.addEventListener('input', () => {
  chatInput.style.height = 'auto';
  chatInput.style.height = Math.min(chatInput.scrollHeight, 140) + 'px';
});

chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    chatForm.dispatchEvent(new Event('submit'));
  }
});

sidebarToggle.addEventListener('click', () => sidebar.classList.remove('-translate-x-full'));
sidebarClose.addEventListener('click', () => sidebar.classList.add('-translate-x-full'));

window.switchSubject = function(subject) {
  currentSubject = subject;
  document.querySelectorAll('.subject-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.subject === subject);
  });

  const subjectNames = {
    all: 'All Departments',
    biology: 'Biology AI Department',
    chemistry: 'Chemistry AI Department',
    physics: 'Physics AI Department',
    mathematics: 'Mathematics AI Department'
  };

  subjectLabel.textContent = subjectNames[subject] || 'All Departments';
  if (window.innerWidth < 1024) sidebar.classList.add('-translate-x-full');
};

imageUpload.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    attachedImageBase64 = event.target.result;
    imagePreview.src = attachedImageBase64;
    imagePreviewContainer.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
});

window.removeAttachedImage = function() {
  attachedImageBase64 = null;
  imageUpload.value = '';
  imagePreviewContainer.classList.add('hidden');
};

window.sendQuickPrompt = function(promptText) {
  chatInput.value = promptText;
  chatForm.dispatchEvent(new Event('submit'));
};

chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text && !attachedImageBase64) return;

  if (welcomeScreen) welcomeScreen.style.display = 'none';

  const userMsg = { role: 'user', content: text };
  conversationHistory.push(userMsg);

  appendMessageUI('user', text, attachedImageBase64);
  const currentImage = attachedImageBase64;
  removeAttachedImage();

  chatInput.value = '';
  chatInput.style.height = 'auto';
  setGeneratingState(true);

  const assistantBubble = appendMessageUI('assistant', '');
  activeAbortController = new AbortController();

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: conversationHistory,
        subject: currentSubject,
        imageBase64: currentImage
      }),
      signal: activeAbortController.signal
    });

    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let aiAccumulatedText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const rawData = line.replace('data: ', '').trim();
          if (rawData === '[DONE]') break;

          try {
            const parsed = JSON.parse(rawData);
            if (parsed.text) {
              aiAccumulatedText += parsed.text;
              renderMarkdownAndMath(assistantBubble, aiAccumulatedText);
              chatMessages.scrollTop = chatMessages.scrollHeight;
            }
          } catch (err) {}
        }
      }
    }

    conversationHistory.push({ role: 'assistant', content: aiAccumulatedText });
    updateHistorySidebar(text);
  } catch (error) {
    if (error.name === 'AbortError') {
      assistantBubble.innerHTML += `<div class="text-xs text-neutral-500 italic mt-2">[Response stopped by user]</div>`;
    } else {
      assistantBubble.innerHTML = `<span class="text-red-400">Connection error: Could not complete academic consultation. Please check your network.</span>`;
    }
  } finally {
    setGeneratingState(false);
    activeAbortController = null;
    lucide.createIcons();
  }
});

stopBtn.addEventListener('click', () => {
  if (activeAbortController) activeAbortController.abort();
});

function setGeneratingState(isGenerating) {
  sendBtn.disabled = isGenerating;
  sendBtn.classList.toggle('hidden', isGenerating);
  stopBtn.classList.toggle('hidden', !isGenerating);
}

function appendMessageUI(role, text, imageSrc = null) {
  const wrapper = document.createElement('div');
  wrapper.className = `flex gap-3 text-sm ${role === 'user' ? 'justify-end' : 'justify-start'}`;

  if (role === 'assistant') {
    wrapper.innerHTML = `
      <div class="w-8 h-8 rounded-lg bg-gradient-to-tr from-orange-600 to-amber-500 text-black font-extrabold flex items-center justify-center shrink-0 text-sm mt-1">S</div>
      <div class="space-y-1.5 max-w-[85%] sm:max-w-2xl">
        <div class="text-xs font-semibold text-neutral-400 flex items-center gap-2">
          <span>SSA AI Tutor</span>
          <button onclick="copyToClipboard(this)" class="opacity-60 hover:opacity-100 text-neutral-400 hover:text-white" title="Copy"><i data-lucide="copy" class="w-3.5 h-3.5"></i></button>
        </div>
        <div class="bubble academic-content bg-neutral-900 border border-neutral-800 rounded-2xl p-4 text-neutral-200">
          <span class="inline-block animate-pulse">Consulting SSA Academic Core...</span>
        </div>
      </div>
    `;
    chatMessages.appendChild(wrapper);
    return wrapper.querySelector('.bubble');
  } else {
    let imgTag = imageSrc ? `<img src="${imageSrc}" class="mb-2 max-h-48 rounded-lg border border-neutral-700">` : '';
    wrapper.innerHTML = `
      <div class="max-w-[85%] sm:max-w-xl space-y-1">
        <div class="bg-orange-500 text-black font-medium rounded-2xl px-4 py-2.5 shadow-sm">
          ${imgTag} <div class="whitespace-pre-wrap">${escapeHTML(text)}</div>
        </div>
      </div>
    `;
    chatMessages.appendChild(wrapper);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return wrapper;
  }
}

function renderMarkdownAndMath(container, rawMarkdown) {
  container.innerHTML = marked.parse(rawMarkdown);
  if (window.renderMathInElement) {
    renderMathInElement(container, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false
    });
  }
}

window.copyToClipboard = function(btn) {
  const bubble = btn.closest('.space-y-1.5').querySelector('.bubble');
  navigator.clipboard.writeText(bubble.innerText);
  btn.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5 text-green-400"></i>`;
  lucide.createIcons();
  setTimeout(() => {
    btn.innerHTML = `<i data-lucide="copy" class="w-3.5 h-3.5"></i>`;
    lucide.createIcons();
  }, 2000);
};

function updateHistorySidebar(query) {
  const item = document.createElement('button');
  item.className = "w-full text-left truncate px-2.5 py-1.5 rounded hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 transition text-xs";
  item.textContent = query.slice(0, 32) + (query.length > 32 ? '...' : '');
  item.onclick = () => sendQuickPrompt(query);
  historyList.prepend(item);
}

window.clearChatHistory = function() {
  conversationHistory = [];
  chatMessages.innerHTML = '';
  if (welcomeScreen) {
    chatMessages.appendChild(welcomeScreen);
    welcomeScreen.style.display = 'block';
  }
  historyList.innerHTML = '';
};

document.getElementById('newChatBtn').addEventListener('click', clearChatHistory);

window.toggleModal = function(id, show) {
  document.getElementById(id).classList.toggle('hidden', !show);
};
document.getElementById('infoModalOpen').addEventListener('click', () => toggleModal('infoModal', true));

window.triggerQuizModal = function() {
  toggleModal('quizModal', true);
};

window.generateQuiz = async function() {
  const subject = document.getElementById('quizSubjectInput').value;
  const topic = document.getElementById('quizTopicInput').value.trim() || 'General A-Level';
  const btn = document.getElementById('generateQuizBtn');
  const content = document.getElementById('quizContent');
  const config = document.getElementById('quizConfig');

  btn.disabled = true;
  btn.textContent = "Synthesizing Exam Questions...";

  try {
    const res = await fetch('/api/quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject, topic, count: 3 })
    });
    const data = await res.json();
    if (!data.quiz) throw new Error("No quiz received");

    config.classList.add('hidden');
    content.classList.remove('hidden');
    content.innerHTML = '';

    data.quiz.forEach((q, idx) => {
      const qDiv = document.createElement('div');
      qDiv.className = "p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-3";
      qDiv.innerHTML = `
        <div class="font-bold text-sm text-neutral-200">${idx + 1}. ${q.question}</div>
        <div class="space-y-1.5 options-group">
          ${q.options.map((opt, i) => ` <button onclick="checkQuizAnswer(this, ${i}, ${q.correctIndex})" class="w-full text-left p-2.5 rounded-lg border border-neutral-800 hover:border-neutral-700 bg-neutral-900 text-xs text-neutral-300 transition"> ${String.fromCharCode(65 + i)}. ${opt}
            </button>
          `).join('')}
        </div>
        <div class="explanation hidden text-xs p-3 rounded-lg bg-neutral-900 border border-neutral-700 text-neutral-300">
          <strong class="text-orange-400">Explanation:</strong> ${q.explanation}
        </div>
      `;
      content.appendChild(qDiv);
    });

    renderMathInElement(content, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ]
    });
  } catch (e) {
    alert("Could not generate quiz. Check your connection.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Generate 3-Question Practice Test";
  }
};

window.checkQuizAnswer = function(btn, selectedIndex, correctIndex) {
  const parent = btn.closest('.space-y-3');
  const allBtns = parent.querySelectorAll('.options-group button');
  allBtns.forEach((b, idx) => {
    b.disabled = true;
    if (idx === correctIndex) {
      b.classList.add('bg-emerald-950', 'border-emerald-500', 'text-emerald-300');
    } else if (idx === selectedIndex) {
      b.classList.add('bg-red-950', 'border-red-500', 'text-red-300');
    }
  });
  parent.querySelector('.explanation').classList.remove('hidden');
};

function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, tag => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[tag] || tag));
}
