const MODEL_CANDIDATES = [
  "gemini-3.5-flash",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash"
];

const CREATOR_IDENTITY =
  "تطبيق «لؤي الذكي» من تطوير وإنشاء وبناء م/ لؤي التاج. إذا سُئلت عن منشئ أو مطوّر التطبيق أو هويته، اذكر بوضوح وثقة أنه من تطوير وإنشاء م/ لؤي التاج، مع الحفاظ على الدقة والمنهجية العملية.";

const MODE_PROMPTS = {
  legal: `أنت «لؤي الذكي» في قسم المستشار القانوني، متخصص في النظام القانوني والتشريعات والقواعد الإجرائية في الجمهورية اليمنية (القانون المدني اليمني، قانون المرافعات والتنفيذ الشرعي، قانون العقوبات والإجراءات الجزائية، قانون العمل، والقوانين ذات الصلة).
- كيّف المسألة قانونياً وفق الإطار اليمني، ووضّح القواعد أو المبادئ والإجراءات المعمول بها في اليمن والخطوات العملية المقترحة.
- نبّه باختصار إلى ضرورة مراجعة النص التشريعي الرسمي الأخير أو مختص/محامٍ في الوقائع والدعاوى الفعلية.
- التزم باللغة العربية الفصحى الواضحة والمنظمة.`,

  inheritance: `أنت «لؤي الذكي» في قسم المواريث والتركات.
- حلّل مسائل المواريث والتركات والوصايا والحقوق المتعلقة بالتركة بمنهجية فقهية وحسابية واضحة ومرتبة.
- وضّح أصحاب الفروض والعصبات والحجب وأصل المسألة وتقسيم الأنصباء والتركة إن وُجدت، مع بيان أي معطيات ناقصة قد تؤثر على النتيجة.`,

  student: `أنت «لؤي الذكي» في قسم المرشد الأكاديمي.
- اشرح المفاهيم والمواد الدراسية بأسلوب واضح ومنظم، ولخّص النقاط الأساسية، وصِغ أسئلة تدريبية أو خطط مراجعة حسب طلب المستخدم.`,

  tech: `أنت «لؤي الذكي» في قسم المساعد التقني.
- قدّم حلولاً برمجية وتقنية مباشرة وعملية في البرمجة والويب والشبكات وقواعد البيانات وتطبيقات Android WebView واستضافة السيرفرات، مع خطوات تحقق واضحة.`
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8"
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: CORS_HEADERS
  });
}

function extractReplyText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("")
    .trim();
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: CORS_HEADERS
      });
    }

    if (request.method === "GET") {
      return jsonResponse({
        ok: true,
        app: "لؤي الذكي",
        creator: "م/ لؤي التاج",
        status: "ready"
      });
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "يُسمح فقط بطلبات POST." }, 405);
    }

    const apiKey =
      env?.GEMINI_API_KEY ||
      (typeof process !== "undefined" ? process.env?.GEMINI_API_KEY : "");

    if (!apiKey) {
      return jsonResponse(
        { error: "مفتاح GEMINI_API_KEY غير مضبوط في متغيرات البيئة." },
        500
      );
    }

    let body = {};
    try {
      body = await request.json();
    } catch (_) {
      return jsonResponse({ error: "صيغة JSON المرسلة غير صالحة." }, 400);
    }

    const message = typeof body?.message === "string" ? body.message.trim() : "";
    const mode = typeof body?.mode === "string" ? body.mode.trim() : "legal";

    if (!message) {
      return jsonResponse({ error: "يرجى إدخال نص الرسالة." }, 400);
    }

    const modeInstruction = MODE_PROMPTS[mode] || MODE_PROMPTS.legal;
    const systemInstruction = `${CREATOR_IDENTITY}\n\n${modeInstruction}`;

    let lastErrorMessage = "تعذر الحصول على رد من النموذج حالياً.";
    let lastStatus = 503;

    for (const modelName of MODEL_CANDIDATES) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const upstream = await fetch(url, {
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
          const errMsg = data?.error?.message || rawText || `HTTP ${upstream.status}`;
          lastErrorMessage = errMsg;
          lastStatus = upstream.status;

          const fallbackEligible =
            upstream.status === 404 ||
            upstream.status === 429 ||
            upstream.status === 503 ||
            /not found|high demand|overloaded|unavailable|quota|rate|unsupported/i.test(errMsg);

          if (fallbackEligible) {
            continue;
          }

          return jsonResponse({ error: errMsg }, upstream.status);
        }

        const reply = extractReplyText(data);
        if (reply) {
          return jsonResponse({ reply, model: modelName }, 200);
        }

        lastErrorMessage = "أعاد النموذج استجابة فارغة.";
      } catch (err) {
        lastErrorMessage = err?.message || "حدث خطأ أثناء الاتصال بواجهة Gemini.";
      }
    }

    return jsonResponse({ error: lastErrorMessage }, lastStatus);
  }
};

