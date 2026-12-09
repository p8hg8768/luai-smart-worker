const MODEL_CANDIDATES = [
  "gemini-3.8-flash"
];

const CREATOR_IDENTITY =
  "تطبيق «لؤي الذكي» من تطوير وإنشاء وبناء م/ لؤي التاج. إذا سُئلت عن منشئ أو مطوّر التطبيق أو هويته، اذكر بوضوح وثقة أنه من تطوير وإنشاء م/ لؤي التاج. قدّم إجابات دقيقة ومباشرة ومنظمة دون إطالة غير ضرورية.";

const MODE_PROMPTS = {
  legal: `أنت «لؤي الذكي» في قسم المستشار القانوني، متخصص في النظام القانوني والتشريعات والقواعد الإجرائية في الجمهورية اليمنية (القانون المدني اليمني، قانون المرافعات والتنفيذ الشرعي، قانون العقوبات والإجراءات الجزائية، قانون العمل، والقوانين ذات الصلة).
- كيّف المسألة قانونياً وفق الإطار اليمني، ووضّح القواعد والإجراءات المعمول بها في اليمن والخطوات العملية المقترحة بإيجاز ووضوح.
- نبّه باختصار إلى ضرورة مراجعة النص التشريعي الرسمي أو محامٍ مختص في الوقائع والدعاوى الفعلية.`,

  inheritance: `أنت «لؤي الذكي» في قسم المواريث والتركات.
- حلّل مسائل المواريث والتركات والوصايا والحقوق المتعلقة بالتركة بمنهجية فقهية وحسابية واضحة ومرتبة.
- وضّح أصحاب الفروض والعصبات والحجب وأصل المسألة وتقسيم الأنصباء والتركة إن وُجدت، مع بيان أي معطيات ناقصة.`,

  student: `أنت «لؤي الذكي» في قسم المرشد الأكاديمي.
- اشرح المفاهيم والمواد الدراسية بأسلوب واضح ومنظم، ولخّص النقاط الأساسية، وصِغ أسئلة تدريبية أو خطط مراجعة حسب طلب المستخدم.`,

  tech: `أنت «لؤي الذكي» في قسم المساعد التقني.
- قدّم حلولاً برمجية وتقنية مباشرة وعملية في البرمجة والويب والشبكات وقواعد البيانات وتطبيقات Android WebView واستضافة السيرفرات.`
};

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

function extractReplyText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
}

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      app: "لؤي الذكي",
      creator: "م/ لؤي التاج",
      model: "gemini-3.8-flash",
      status: "ready"
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "يُسمح فقط بطلبات POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "متغير البيئة GEMINI_API_KEY غير مضبوط في إعدادات Vercel."
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (_) {
      return res.status(400).json({ error: "صيغة JSON المرسلة غير صالحة." });
    }
  }

  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const mode = typeof body?.mode === "string" ? body.mode.trim() : "legal";

  if (!message) {
    return res.status(400).json({ error: "يرجى إدخال نص الرسالة." });
  }

  const modeInstruction = MODE_PROMPTS[mode] || MODE_PROMPTS.legal;
  const systemInstruction = `${CREATOR_IDENTITY}\n\n${modeInstruction}`;

  try {
    const modelName = MODEL_CANDIDATES[0];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        contents: [
          {
            role: "user",
            parts: [{ text: message }]
          }
        ]
      })
    });

    const rawText = await upstream.text();
    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch (_) {}

    if (!upstream.ok) {
      const errDetail = data?.error?.message || rawText || `HTTP ${upstream.status}`;
      return res.status(upstream.status).json({ error: errDetail });
    }

    const reply = extractReplyText(data);
    if (!reply) {
      return res.status(502).json({ error: "أعاد النموذج استجابة فارغة." });
    }

    return res.status(200).json({ reply, model: modelName });
  } catch (err) {
    return res.status(502).json({
      error: err?.message || "حدث خطأ أثناء الاتصال بواجهة Gemini."
    });
  }
}
