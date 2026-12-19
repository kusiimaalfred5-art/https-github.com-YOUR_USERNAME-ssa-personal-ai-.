require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { GoogleGenAI } = require('@google/genai');

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.GEMINI_API_KEY) {
  console.error("FATAL: GEMINI_API_KEY is not defined in environment variables.");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.static('public'));

const apiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  message: { error: "Too many requests. Please wait a few minutes." }
});
app.use('/api/', apiLimiter);

const SSA_KNOWLEDGE_BASE = `
You are "SSA Personal AI Intelligence" (SSA AI), the dedicated AI learning partner for Science Scholars Academy (SSA).
Tagline: "Your Personal Science Learning Intelligence."
Motto: "Best of Science."

OFFICIAL SCIENCE SCHOLARS ACADEMY (SSA) DETAILS:
- Website: https://studywithssa.com/
- YouTube Channel: https://youtube.com/@studywithssa
- WhatsApp Channel: https://whatsapp.com/channel/0029VbBfReE6xCSR7ku4Qz36
- Android App: https://play.google.com/store/apps/details?id=com.ssascholars.app
- iOS App: https://apps.apple.com/ug/app/science-scholars-academy-ssa/id6788124610
- Tutorial: https://youtu.be/VQr1m_-J3pg
- Leadership & Contacts:
  * Alfred-SSA | UnR21: +256 708 809766
  * Paul Tutor: +256 753 279592

CORE SSA PROGRAMMES:
- SSA Academic Marathon: Held annually between December and January for Senior Five (S.5) advancing to Senior Six (S.6). Finishes remaining syllabus coverage in Biology, Chemistry, Physics, and Mathematics through live virtual rooms and recorded resource modules.
- School Representation: Students can apply via Alfred (+256 708 809766) or Paul (+256 753 279592) to become SSA student ambassadors in their schools.

ACADEMIC PROBLEM-SOLVING RULES:
- Provide formula, substitution, working, SI units, and final answer.
- Format all equations using standard LaTeX ($...$ and $$...$$).
`;

app.post('/api/chat', async (req, res) => {
  const { messages, subject, imageBase64 } = req.body;

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "Missing or invalid messages array." });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const activeSubjectContext = subject && subject !== 'all' 
      ? `\nCURRENT SUBJECT FOCUS: ${subject.toUpperCase()} AI DEPARTMENT.` 
      : `\nGENERAL ACADEMIC & SSA INFORMATION MODE.`;

    const fullSystemInstruction = SSA_KNOWLEDGE_BASE + activeSubjectContext;

    const contents = messages.map((m, idx) => {
      const isLast = idx === messages.length - 1;
      const parts = [{ text: m.content }];

      if (isLast && m.role === 'user' && imageBase64) {
        const matches = imageBase64.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
        if (matches) {
          parts.unshift({
            inlineData: {
              mimeType: matches[1],
              data: matches[2]
            }
          });
        }
      }

      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: parts
      };
    });

    const responseStream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      contents: contents,
      config: {
        systemInstruction: fullSystemInstruction,
        temperature: 0.35,
        maxOutputTokens: 2048,
      }
    });

    for await (const chunk of responseStream) {
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
      }
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (error) {
    console.error("AI Generation Error:", error);
    res.write(`data: ${JSON.stringify({ error: "Academic engine error: " + (error.message || "Failed to process question.") })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  }
});

app.post('/api/quiz', async (req, res) => {
  const { subject, topic, count = 3 } = req.body;
  try {
    const prompt = `Generate a rigorous A-Level academic quiz for ${subject || 'Science'} on topic: "${topic || 'General A-Level'}". Produce exactly ${count} multiple choice questions.
Return ONLY valid JSON matching this schema:
[
  {
    "question": "Question text with LaTeX math if needed",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctIndex": 0,
    "explanation": "Detailed step-by-step scientific explanation."
  }
]`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        systemInstruction: "You are an expert A-Level examiner. Output strict JSON only without markdown code blocks.",
        responseMimeType: "application/json"
      }
    });

    const quizData = JSON.parse(response.text.trim());
    res.json({ success: true, quiz: quizData });
  } catch (error) {
    console.error("Quiz Error:", error);
    res.status(500).json({ error: "Failed to generate academic quiz." });
  }
});

app.listen(PORT, () => {
  console.log(`SSA PERSONAL AI RUNNING ON PORT ${PORT}`);
});
