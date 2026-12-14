export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY haijawekwa kwenye Vercel.' });
  }

  try {
    const { message, tone = 'Sanifu', dialect = 'TZ' } = req.body || {};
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
      'Toa majibu mafupi, yaliyoandikwa kwa mpangilio mzuri (tumia namba au nukta pale inapofaa). Usiombe wala kuhifadhi PIN au namba za siri.'
    ].join(' ');

    const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: cleanMessage }]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1000
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'Hitilafu ya Gemini API'
      });
    }

    const reply =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ||
      'Samahani, sikuweza kupata jibu sasa hivi. Jaribu tena.';

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: 'Tatizo la mtandao limetokea. Jaribu tena.' });
  }
}
