export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY haijawekwa kwenye Vercel.' });
  }

  try {
    const { message, history = [], tone = 'Sanifu', dialect = 'TZ' } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Tafadhali andika ujumbe.' });
    }

    const cleanMessage = message.trim().slice(0, 3000);

    const dialectRules = {
      TZ: 'Tumia Kiswahili fasaha cha Tanzania kinachoeleweka kwa urahisi na heshima. Tumia mifano ya TSh na maisha ya Tanzania.',
      KE: 'Tumia Kiswahili cha Kenya (unaweza kuchanganya maneno mepesi ya kawaida au Sheng nyepesi kama mtindo ni Kawaida). Tumia mifano ya KES/M-Pesa.',
      DRC: 'Tumia Kiswahili rahisi kinachoeleweka DRC Mashariki, Rwanda na Burundi; ukiona neno la Kifaransa, litafsiri vizuri.',
      UG: 'Tumia Kiswahili rahisi na safi kinachoeleweka Uganda na Afrika Mashariki.'
    };

    const toneRules = {
      Sanifu: 'Jibu kwa Kiswahili Sanifu kilichonyooka, wazi, na cha kitaalamu.',
      Kawaida: 'Jibu kwa lugha nyepesi, ya kirafiki na ya kila siku kama rafiki wa karibu.',
      Biashara: 'Jibu kama mshauri bingwa wa biashara, mauzo (WhatsApp/TikTok), CV, na huduma kwa wateja.'
    };

    const systemPrompt = [
      'Wewe ni Rafiki AI, msaidizi mwerevu wa Kiswahili kwa watumiaji wa Afrika Mashariki.',
      dialectRules[dialect] || dialectRules.TZ,
      toneRules[tone] || toneRules.Sanifu,
      'Mtumiaji akiweka maandishi ya Kiingereza, mtafsirie na kumwelewesha kwa Kiswahili rahisi pamoja na mifano.',
      'Toa majibu kamili, yaliyoandikwa kwa mpangilio mzuri (tumia namba au nukta pale inapofaa). Usiombe wala kuhifadhi PIN au namba za siri.'
    ].join(' ');

    const safeHistory = Array.isArray(history)
      ? history
          .slice(-10)
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'model') &&
              typeof m.text === 'string' &&
              m.text.trim()
          )
          .map((m) => ({
            role: m.role,
            parts: [{ text: m.text.trim().slice(0, 3000) }]
          }))
      : [];

    const contents = [
      ...safeHistory,
      {
        role: 'user',
        parts: [{ text: cleanMessage }]
      }
    ];

    const modelsToTry = [
      ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite'
    ].filter((m, idx, arr) => arr.indexOf(m) === idx);

    let lastStatus = 500;
    let lastError = 'Hitilafu ya Gemini API';

    for (const model of modelsToTry) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

      const generationConfig = {
        temperature: 0.7,
        maxOutputTokens: 4096
      };

      if (model.startsWith('gemini-2.5-flash')) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }]
            },
            contents,
            generationConfig
          })
        });

        clearTimeout(timeoutId);
        const data = await response.json();

        if (response.ok) {
          const reply =
            data?.candidates?.[0]?.content?.parts
              ?.filter((p) => !p.thought && typeof p.text === 'string')
              .map((p) => p.text)
              .join('')
              .trim() || 'Samahani, sikuweza kupata jibu sasa hivi. Jaribu tena.';

          return res.status(200).json({ reply });
        }

        lastStatus = response.status;
        lastError = data?.error?.message || lastError;

        if (![404, 429, 500, 503].includes(response.status)) {
          break;
        }
      } catch (fetchErr) {
        clearTimeout(timeoutId);
        lastStatus = 504;
        lastError = 'Muda wa kusubiri jibu umeisha.';
      }
    }

    if (lastStatus === 429 || lastStatus === 503 || lastStatus === 504) {
      return res.status(lastStatus).json({
        error: 'Rafiki ana maombi mengi kwa sasa. Tafadhali jaribu tena baada ya sekunde chache.'
      });
    }

    return res.status(lastStatus).json({ error: lastError });
  } catch (err) {
    return res.status(500).json({ error: 'Tatizo la mtandao limetokea. Jaribu tena.' });
  }
}
