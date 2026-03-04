export default async (req, context) => {
  try {
    const wikiUrl = "https://blox-fruits.fandom.com/wiki/Blox_Fruits_%22Stock%22";
    const html = await fetch(wikiUrl, {
      headers: { "user-agent": "Mozilla/5.0 (StockBot)", "accept": "text/html" }
    }).then(r => r.text());

    const apiKey = context?.env?.OPENAI_API_KEY;
    const model = context?.env?.OPENAI_MODEL || "gpt-4.1-mini";

    if (apiKey) {
      const prompt = [
        "Extract the CURRENT Blox Fruits dealer stock from this HTML page.",
        "Return STRICT JSON with keys: normal (array of fruit names), mirage (array of fruit names).",
        "Only include fruit names. No extra keys.",
        "",
        "HTML:",
        html.slice(0, 180000)
      ].join("\n");

      const resp = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          input: prompt,
          text: { format: { type: "json_object" } }
        })
      });

      if (!resp.ok) {
        const errTxt = await resp.text();
        return new Response(JSON.stringify({ ok:false, error:"OpenAI request failed", details: errTxt }), { status: 500 });
      }

      const out = await resp.json();
      const txt = out.output_text || "{}";
      let parsed;
      try { parsed = JSON.parse(txt); } catch { parsed = {}; }

      const normal = Array.isArray(parsed.normal) ? parsed.normal : [];
      const mirage = Array.isArray(parsed.mirage) ? parsed.mirage : [];

      return new Response(JSON.stringify({ ok:true, source:"wiki+openai", fetchedAt:Date.now(), wikiUrl, normal, mirage }),
        { headers: { "content-type": "application/json" } });
    }

    // fallback heuristic
    const strip = (s) => s.replace(/<[^>]*>/g, " ");
    const text = strip(html).replace(/\s+/g, " ");

    const pickNear = (kw, len=2000) => {
      const i = text.toLowerCase().indexOf(kw.toLowerCase());
      if (i < 0) return "";
      return text.slice(Math.max(0, i - 200), i + len);
    };

    const blockCurrent = pickNear("Current Stock", 3500) || pickNear("Normal Stock", 3500);
    const blockMirage  = pickNear("Mirage Stock", 3500) || pickNear("Advanced Fruit Dealer", 3500);

    const known = [
      "Rocket","Spin","Blade","Spring","Bomb","Smoke","Spike","Flame","Dark","Sand","Ice","Diamond","Eagle",
      "Rubber","Ghost","Light","Magma","Quake","Love","Spider","Phoenix","Sound","Blizzard","Buddha","Portal",
      "Pain","Rumble","Shadow","Mammoth","Spirit","Gravity","Venom","T-Rex","Dough","Leopard","Gas","Control",
      "Yeti","Tiger","Kitsune","East Dragon","West Dragon","Dragon","Eclipse"
    ];

    const extract = (block) => {
      const found = new Set();
      for (const name of known) {
        const esc = name.replace(/[-/\\^$*+?.()|[\]{}]/g,'\\$&');
        const re = new RegExp(`\\b${esc}\\b`, "i");
        if (re.test(block)) found.add(name);
      }
      return Array.from(found);
    };

    const normal = extract(blockCurrent);
    const mirage = extract(blockMirage);

    return new Response(JSON.stringify({ ok:true, source:"wiki+heuristic", fetchedAt:Date.now(), wikiUrl, normal, mirage }),
      { headers: { "content-type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok:false, error:String(e) }), { status: 500 });
  }
};
