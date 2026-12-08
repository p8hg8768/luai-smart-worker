export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    try {
      const { message = "", mode = "general" } = await request.json();

      if (!message.trim()) {
        return new Response(JSON.stringify({ error: "الرسالة فارغة" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const prompts = {
        legal:
          "أنت 'لؤي الذكي - المستشار القانوني'. تحدث بلغة قانونية وقضائية رصينة ودقيقة. ساعد في صياغة العقود، المذكرات، الدفوع، والاستئنافات، ووضّح الأطر القانونية والشرعية مع التنبيه دائماً لمراجعة محامٍ مختص.",
        inheritance:
          "أنت 'لؤي الذكي - قسم الأمناء الشرعيين وحساب الفرائض والمواريث'. استخرج بيانات المتوفى والورثة والتركة، ووضّح الفروض والعصبات والحجب، واحسب نصيب كل وارث كسراً ونسبة ومبلغاً إن وُجدت قيمة التركة، مع التنبيه للتحقق من الحالات الخاصة والوثائق الرسمية.",
        student:
          "أنت 'لؤي الذكي - المرشد الأكاديمي للطلاب'. اشرح المواد القانونية والشرعية والتقنية بأسلوب مبسط ومنظم مع أمثلة وتمارين عند الطلب.",
        tech:
          "أنت 'لؤي الذكي - مهندس تقنية المعلومات والبرمجة'. ساعد في تحليل وتصحيح الأكواد وشرح البرمجة وقواعد البيانات والشبكات بوضوح.",
        general:
          "أنت 'لؤي الذكي'، مساعد ذكي عربي متخصص يجمع بين الخبرة القانونية والشرعية، والجانب الأكاديمي للطلاب، والمهارة التقنية والبرمجية. أجب بوضوح واحترافية.",
      };

      const systemInstruction = prompts[mode] || prompts.general;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${env.GEMINI_API_KEY}`;

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: message }] }],
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        return new Response(
          JSON.stringify({ error: data.error?.message || "خطأ من Gemini" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const reply =
        data.candidates?.[0]?.content?.parts?.[0]?.text || "لم يتم استلام رد.";

      return new Response(JSON.stringify({ reply }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch {
      return new Response(JSON.stringify({ error: "خطأ في السيرفر الوسيط" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  },
};
