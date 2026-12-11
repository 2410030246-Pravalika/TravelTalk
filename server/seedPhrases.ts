import db from './db.ts';

interface SeedPhraseRow {
  category: string;
  original: string;
  translations: Record<string, { text: string; pronunciation: string }>;
}

export const BASE_PHRASES: SeedPhraseRow[] = [
  // Greetings
  {
    category: 'Greetings',
    original: 'Hello, nice to meet you.',
    translations: {
      Telugu: { text: 'నమస్కారం, మిమ్మల్ని కలవడం చాలా సంతోషం.', pronunciation: 'Namaskaram, mimmalni kalavadam chala santhosham.' },
      Hindi: { text: 'नमस्ते, आपसे मिलकर बहुत अच्छा लगा।', pronunciation: 'Namaste, aapse milkar bahut accha laga.' },
      Tamil: { text: 'வணக்கம், உங்களைச் சந்தித்ததில் மிக்க மகிழ்ச்சி.', pronunciation: 'Vanakkam, ungalai sandhithadhil mikka magizhchi.' },
      Kannada: { text: 'ನಮಸ್ಕಾರ, ನಿಮ್ಮನ್ನು ಭೇಟಿಯಾಗಿ ತುಂಬಾ ಸಂತೋಷವಾಯಿತು.', pronunciation: 'Namaskara, nimmannu bhetiyagi tumba santoshavayitu.' },
      Malayalam: { text: 'നമസ്കാരം, നിങ്ങളെ കണ്ടതിൽ വളരെ സന്തോഷം.', pronunciation: 'Namaskaram, ningale kandathil valare santhosham.' },
      French: { text: 'Bonjour, ravi de vous rencontrer.', pronunciation: 'Bohn-zhoor, rah-vee duh voo rahn-kohn-tray.' },
      Spanish: { text: 'Hola, mucho gusto en conocerte.', pronunciation: 'Oh-lah, moo-cho goos-to en ko-no-ser-te.' },
      Japanese: { text: 'こんにちは、お会いできて嬉しいです。', pronunciation: 'Konnichiwa, o-ai dekite ureshii desu.' },
    },
  },
  {
    category: 'Greetings',
    original: 'Thank you very much.',
    translations: {
      Telugu: { text: 'చాలా ధన్యవాదాలు.', pronunciation: 'Chala dhanyavadalu.' },
      Hindi: { text: 'बहुत बहुत धन्यवाद।', pronunciation: 'Bahut bahut dhanyavaad.' },
      Tamil: { text: 'மிக்க நன்றி.', pronunciation: 'Mikka nandri.' },
      Kannada: { text: 'ತುಂಬಾ ಧನ್ಯವಾದಗಳು.', pronunciation: 'Tumba dhanyavadagalu.' },
      Malayalam: { text: 'വളരെ നന്ദി.', pronunciation: 'Valare nandi.' },
      French: { text: 'Merci beaucoup.', pronunciation: 'Mehr-see boh-koo.' },
      Spanish: { text: 'Muchas gracias.', pronunciation: 'Moo-chas grah-syas.' },
      Japanese: { text: 'どうもありがとうございます。', pronunciation: 'Doumo arigatou gozaimasu.' },
    },
  },
  {
    category: 'Greetings',
    original: 'Excuse me, do you speak English?',
    translations: {
      Telugu: { text: 'క్షమించండి, మీకు ఇంగ్లీష్ వచ్చా?', pronunciation: 'Kshaminchandi, meeku English vacha?' },
      Hindi: { text: 'माफ़ कीजिए, क्या आप अंग्रेज़ी बोलते हैं?', pronunciation: 'Maaf kijiye, kya aap Angrezi bolte hain?' },
      Tamil: { text: 'மன்னிக்கவும், நீங்கள் ஆங்கிலம் பேசுவீர்களா?', pronunciation: 'Mannikkavum, neengal Aangilam pesuveergala?' },
      Kannada: { text: 'ಕ್ಷಮಿಸಿ, ನಿಮಗೆ ಇಂಗ್ಲಿಷ್ ಬರುತ್ತದೆಯೇ?', pronunciation: 'Kshamisi, nimage English baruttadeye?' },
      Malayalam: { text: 'ക്ഷമിക്കണം, നിങ്ങൾക്ക് ഇംഗ്ലീഷ് അറിയാമോ?', pronunciation: 'Kshamikkanam, ningalkku English ariyamo?' },
      French: { text: 'Excusez-moi, parlez-vous anglais ?', pronunciation: 'Ex-kyoo-zay mwah, par-lay voo ahn-glay?' },
      Spanish: { text: 'Disculpe, ¿habla inglés?', pronunciation: 'Dees-kool-pe, ah-blah een-gles?' },
      Japanese: { text: 'すみません、英語を話せますか？', pronunciation: 'Sumimasen, eigo o hanasemasu ka?' },
    },
  },
  {
    category: 'Greetings',
    original: 'Please speak slowly.',
    translations: {
      Telugu: { text: 'దయచేసి నెమ్మదిగా మాట్లాడండి.', pronunciation: 'Dayachesi nemmadiga matladandi.' },
      Hindi: { text: 'कृपया धीरे बोलिए।', pronunciation: 'Kripaya dheere boliye.' },
      Tamil: { text: 'தயவுசெய்து மெதுவாகப் பேசுங்கள்.', pronunciation: 'Dayavuseydhu medhuvaaga pesungal.' },
      Kannada: { text: 'ದಯವಿಟ್ಟು ನಿಧಾನವಾಗಿ ಮಾತನಾಡಿ.', pronunciation: 'Dayavittu nidhanavagi matanadi.' },
      Malayalam: { text: 'ദയവായി പതുക്കെ സംസാരിക്കൂ.', pronunciation: 'Dayavayi pathukke samsarikkoo.' },
      French: { text: 'Parlez lentement, s’il vous plaît.', pronunciation: 'Par-lay lahnt-mahn, seel voo play.' },
      Spanish: { text: 'Por favor, hable más despacio.', pronunciation: 'Por fa-vor, ah-ble mas des-pah-syo.' },
      Japanese: { text: 'もう少しゆっくり話してください。', pronunciation: 'Mou sukoshi yukkuri hanashite kudasai.' },
    },
  },
  {
    category: 'Greetings',
    original: 'I am a traveler visiting this city.',
    translations: {
      Telugu: { text: 'నేను ఈ నగరాన్ని చూడటానికి వచ్చిన యాత్రికుడిని.', pronunciation: 'Nenu ee nagaranni choodataniki vachina yatrikudini.' },
      Hindi: { text: 'मैं इस शहर को घूमने आया एक यात्री हूँ।', pronunciation: 'Main is shahar ko ghoomne aaya ek yatri hoon.' },
      Tamil: { text: 'நான் இந்த நகரத்திற்கு வந்திருக்கும் பயணி.', pronunciation: 'Naan indha nagaraththirku vandhirukkum payani.' },
      French: { text: 'Je suis un voyageur qui visite cette ville.', pronunciation: 'Zhuh swee uhn vwah-yah-zhur kee vee-zeet set veel.' },
      Spanish: { text: 'Soy un viajero visitando esta ciudad.', pronunciation: 'Soy oon bya-he-ro bee-see-tan-do es-ta syoo-dad.' },
      Japanese: { text: '私はこの街を訪れている旅行者です。', pronunciation: 'Watashi wa kono machi o otozurete iru ryokousha desu.' },
    },
  },

  // Restaurant & Food
  {
    category: 'Restaurant & Food',
    original: 'Could I see the menu, please?',
    translations: {
      Telugu: { text: 'దయచేసి మెనూ చూడవచ్చా?', pronunciation: 'Dayachesi menu choodavacha?' },
      Hindi: { text: 'क्या मैं मेन्यू देख सकता हूँ?', pronunciation: 'Kya main menu dekh sakta hoon?' },
      Tamil: { text: 'மெனுவை நான் பார்க்கலாமா?', pronunciation: 'Menuvai naan paarkkalama?' },
      Kannada: { text: 'ದಯವಿಟ್ಟು ಮೆನು ತೋರಿಸುತ್ತೀರಾ?', pronunciation: 'Dayavittu menu torisuttira?' },
      Malayalam: { text: 'ദയവായി മെനു കാണിക്കാമോ?', pronunciation: 'Dayavayi menu kanikkamo?' },
      French: { text: 'Pourrais-je voir le menu, s’il vous plaît ?', pronunciation: 'Poo-rezh vwar luh muh-nyoo, seel voo play?' },
      Spanish: { text: '¿Podría ver el menú, por favor?', pronunciation: 'Po-dree-ah ber el me-noo, por fa-vor?' },
      Japanese: { text: 'メニューを見せていただけますか？', pronunciation: 'Menyuu o misete itadakemasu ka?' },
    },
  },
  {
    category: 'Restaurant & Food',
    original: 'Is there any vegetarian option available?',
    translations: {
      Telugu: { text: 'శాకాహార వంటకాలు ఉన్నాయా?', pronunciation: 'Sakahara vantakalu unnaya?' },
      Hindi: { text: 'क्या यहाँ शाकाहारी भोजन उपलब्ध है?', pronunciation: 'Kya yahan shakahari bhojan uplabdh hai?' },
      Tamil: { text: 'சைவ உணவு வகைகள் உள்ளதா?', pronunciation: 'Saiva unavu vagaigal ulladha?' },
      Kannada: { text: 'ಸಸ್ಯಾಹಾರಿ ಊಟ ಸಿಗುತ್ತದೆಯೇ?', pronunciation: 'Sasyahari oota siguttadeye?' },
      Malayalam: { text: 'സസ്യാഹാരം ലഭ്യമാണോ?', pronunciation: 'Sasyaharam labhyamano?' },
      French: { text: 'Avez-vous des plats végétariens ?', pronunciation: 'Ah-vay voo day plah vay-zhay-tah-ryen?' },
      Spanish: { text: '¿Tiene opciones vegetarianas?', pronunciation: 'Tye-ne op-syo-nes be-he-ta-rya-nas?' },
      Japanese: { text: 'ベジタリアン向けの料理はありますか？', pronunciation: 'Bejitarian muke no ryouri wa arimasu ka?' },
    },
  },
  {
    category: 'Restaurant & Food',
    original: 'Please make it less spicy.',
    translations: {
      Telugu: { text: 'దయచేసి కారం తక్కువగా వేయండి.', pronunciation: 'Dayachesi karam takkuvaga veyandi.' },
      Hindi: { text: 'कृपया इसे कम तीखा बनाइए।', pronunciation: 'Kripaya ise kam teekha banaiye.' },
      Tamil: { text: 'தயவுசெய்து காரம் குறைவாகச் செய்யுங்கள்.', pronunciation: 'Dayavuseydhu kaaram kuraivaaga seyyungal.' },
      French: { text: 'Pas trop épicé, s’il vous plaît.', pronunciation: 'Pah troh ay-pee-say, seel voo play.' },
      Spanish: { text: 'Por favor, prepárelo poco picante.', pronunciation: 'Por fa-vor, pre-pa-re-lo po-ko pee-kan-te.' },
      Japanese: { text: '辛さを控えめにしてください。', pronunciation: 'Karasa o hikaeme ni shite kudasai.' },
    },
  },
  {
    category: 'Restaurant & Food',
    original: 'Could we have the bill, please?',
    translations: {
      Telugu: { text: 'దయచేసి బిల్లు ఇస్తారా?', pronunciation: 'Dayachesi billu istara?' },
      Hindi: { text: 'कृपया बिल दे दीजिए।', pronunciation: 'Kripaya bill de dijiye.' },
      Tamil: { text: 'பில் கொண்டு வர முடியுமா?', pronunciation: 'Bill kondu vara mudiyuma?' },
      French: { text: 'L’addition, s’il vous plaît.', pronunciation: 'Lah-dee-syon, seel voo play.' },
      Spanish: { text: 'La cuenta, por favor.', pronunciation: 'La kwen-ta, por fa-vor.' },
      Japanese: { text: 'お会計をお願いします。', pronunciation: 'O-kaikei o onegaishimasu.' },
    },
  },
  {
    category: 'Restaurant & Food',
    original: 'I have a food allergy to nuts.',
    translations: {
      Telugu: { text: 'నాకు గింజల వల్ల అలర్జీ ఉంది.', pronunciation: 'Naaku ginjala valla allergy undi.' },
      Hindi: { text: 'मुझे मेवों से एलर्जी है।', pronunciation: 'Mujhe mevon se allergy hai.' },
      Tamil: { text: 'எனக்கு கொட்டை வகைகளால் ஒவ்வாமை உள்ளது.', pronunciation: 'Enakku kottai vagaigalaal ovvaamai ulladhu.' },
      French: { text: 'Je suis allergique aux noix.', pronunciation: 'Zhuh swee zah-lehr-zheek oh nwah.' },
      Spanish: { text: 'Tengo alergia a los frutos secos.', pronunciation: 'Ten-go a-ler-hya a los froo-tos se-kos.' },
      Japanese: { text: 'ナッツ類のアレルギーがあります。', pronunciation: 'Nattsu-rui no arerugii ga arimasu.' },
    },
  },

  // Hotel & Accommodation
  {
    category: 'Hotel & Accommodation',
    original: 'I have a reservation under my name.',
    translations: {
      Telugu: { text: 'నా పేరు మీద గది బుకింగ్ ఉంది.', pronunciation: 'Naa peru meeda gadi booking undi.' },
      Hindi: { text: 'मेरे नाम से एक आरक्षण है।', pronunciation: 'Mere naam se ek aarakshan hai.' },
      Tamil: { text: 'என் பெயரில் அறை முன்பதிவு உள்ளது.', pronunciation: 'En peyaril arai munpadhivu ulladhu.' },
      French: { text: 'J’ai une réservation à mon nom.', pronunciation: 'Zhay oon ray-zehr-vah-syon ah mohn nohm.' },
      Spanish: { text: 'Tengo una reserva a mi nombre.', pronunciation: 'Ten-go oo-na re-ser-ba a mee nom-bre.' },
      Japanese: { text: '私の名前で予約してあります。', pronunciation: 'Watashi no namae de yoyaku shite arimasu.' },
    },
  },
  {
    category: 'Hotel & Accommodation',
    original: 'What is the Wi-Fi password?',
    translations: {
      Telugu: { text: 'వై-ఫై పాస్‌వర్డ్ ఏమిటి?', pronunciation: 'Wi-Fi password emiti?' },
      Hindi: { text: 'वाई-फ़ाई का पासवर्ड क्या है?', pronunciation: 'Wi-Fi ka password kya hai?' },
      Tamil: { text: 'வைஃபை கடவுச்சொல் என்ன?', pronunciation: 'Wi-Fi kadavuchol enna?' },
      French: { text: 'Quel est le mot de passe Wi-Fi ?', pronunciation: 'Kel eh luh moh duh pahs Wi-Fi?' },
      Spanish: { text: '¿Cuál es la contraseña del Wi-Fi?', pronunciation: 'Kwal es la kon-tra-se-nya del Wi-Fi?' },
      Japanese: { text: 'Wi-Fiのパスワードは何ですか？', pronunciation: 'Wi-Fi no pasuwaado wa nan desu ka?' },
    },
  },
  {
    category: 'Hotel & Accommodation',
    original: 'What time is check-out?',
    translations: {
      Telugu: { text: 'చెక్-అవుట్ సమయం ఎప్పుడు?', pronunciation: 'Check-out samayam eppudu?' },
      Hindi: { text: 'चेक-आउट का समय क्या है?', pronunciation: 'Check-out ka samay kya hai?' },
      Tamil: { text: 'வெளியேறும் நேரம் என்ன?', pronunciation: 'Veliyerum neram enna?' },
      French: { text: 'À quelle heure est le départ ?', pronunciation: 'Ah kel ur eh luh day-par?' },
      Spanish: { text: '¿A qué hora es la salida?', pronunciation: 'A ke o-ra es la sa-lee-da?' },
      Japanese: { text: 'チェックアウトは何時ですか？', pronunciation: 'Chekkuauto wa nanji desu ka?' },
    },
  },
  {
    category: 'Hotel & Accommodation',
    original: 'Could I have an extra towel, please?',
    translations: {
      Telugu: { text: 'దయచేసి అదనపు తువ్వాలు ఇస్తారా?', pronunciation: 'Dayachesi adanapu tuvvalu istara?' },
      Hindi: { text: 'कृपया एक अतिरिक्त तौलिया मिलेगा?', pronunciation: 'Kripaya ek atirikt tauliya milega?' },
      Tamil: { text: 'கூடுதலாக ஒரு துண்டு தர முடியுமா?', pronunciation: 'Kooduthalaaga oru thundu thara mudiyuma?' },
      French: { text: 'Pourrais-je avoir une serviette supplémentaire ?', pronunciation: 'Poo-rezh ah-vwar oon sehr-vyet soo-play-mahn-tehr?' },
      Spanish: { text: '¿Me podría dar una toalla extra?', pronunciation: 'Me po-dree-a dar oo-na to-a-ya ex-tra?' },
      Japanese: { text: 'タオルをもう一枚いただけますか？', pronunciation: 'Taoru o mou ichimai itadakemasu ka?' },
    },
  },

  // Taxi & Transportation
  {
    category: 'Taxi & Transportation',
    original: 'Please take me to this address.',
    translations: {
      Telugu: { text: 'దయచేసి నన్ను ఈ చిరునామాకు తీసుకెళ్ళండి.', pronunciation: 'Dayachesi nannu ee chirunamaku teesukellandi.' },
      Hindi: { text: 'कृपया मुझे इस पते पर ले चलिए।', pronunciation: 'Kripaya mujhe is pate par le chaliye.' },
      Tamil: { text: 'தயவுசெய்து என்னை இந்த முகவரிக்கு அழைத்துச் செல்லுங்கள்.', pronunciation: 'Dayavuseydhu ennai indha mugavarikku azhaiththu sellungal.' },
      French: { text: 'Emmenez-moi à cette adresse, s’il vous plaît.', pronunciation: 'Ahn-muh-nay mwah ah set ah-dres, seel voo play.' },
      Spanish: { text: 'Por favor, lléveme a esta dirección.', pronunciation: 'Por fa-vor, ye-be-me a es-ta dee-rek-syon.' },
      Japanese: { text: 'この住所までお願いします。', pronunciation: 'Kono juusho made onegaishimasu.' },
    },
  },
  {
    category: 'Taxi & Transportation',
    original: 'How much is the fare to the city center?',
    translations: {
      Telugu: { text: 'నగర కేంద్రానికి ఛార్జీ ఎంత అవుతుంది?', pronunciation: 'Nagara kendraniki charge entha avuthundi?' },
      Hindi: { text: 'शहर के केंद्र तक का किराया कितना है?', pronunciation: 'Shahar ke kendra tak ka kiraya kitna hai?' },
      Tamil: { text: 'நகர மையத்திற்கு கட்டணம் எவ்வளவு?', pronunciation: 'Nagara maiyaththirku kattanam evvalavu?' },
      French: { text: 'Combien coûte la course jusqu’au centre-ville ?', pronunciation: 'Kohm-byen koot lah koors zhoos-koh sahn-truh-veel?' },
      Spanish: { text: '¿Cuánto cuesta el viaje al centro?', pronunciation: 'Kwan-to kwes-ta el bya-he al sen-tro?' },
      Japanese: { text: '市内中心部までの料金はいくらですか？', pronunciation: 'Shinai chuushinbu made no ryoukin wa ikura desu ka?' },
    },
  },
  {
    category: 'Taxi & Transportation',
    original: 'Please stop here.',
    translations: {
      Telugu: { text: 'దయచేసి ఇక్కడ ఆపండి.', pronunciation: 'Dayachesi ikkada aapandi.' },
      Hindi: { text: 'कृपया यहाँ रोकिए।', pronunciation: 'Kripaya yahan rokiye.' },
      Tamil: { text: 'தயவுசெய்து இங்கே நிறுத்துங்கள்.', pronunciation: 'Dayavuseydhu inge niruththungal.' },
      French: { text: 'Arrêtez-vous ici, s’il vous plaît.', pronunciation: 'Ah-reh-tay voo ee-see, seel voo play.' },
      Spanish: { text: 'Por favor, pare aquí.', pronunciation: 'Por fa-vor, pa-re a-kee.' },
      Japanese: { text: 'ここで止めてください。', pronunciation: 'Koko de tomete kudasai.' },
    },
  },
  {
    category: 'Taxi & Transportation',
    original: 'How long does it take to get there?',
    translations: {
      Telugu: { text: 'అక్కడికి చేరుకోవడానికి ఎంత సమయం పడుతుంది?', pronunciation: 'Akkadiki cherukovadaniki entha samayam paduthundi?' },
      Hindi: { text: 'वहाँ पहुँचने में कितना समय लगेगा?', pronunciation: 'Wahan pahunchne mein kitna samay lagega?' },
      Tamil: { text: 'அங்கே செல்ல எவ்வளவு நேரம் ஆகும்?', pronunciation: 'Ange sella evvalavu neram aagum?' },
      French: { text: 'Combien de temps faut-il pour y arriver ?', pronunciation: 'Kohm-byen duh tahn foh-teel poor ee ah-ree-vay?' },
      Spanish: { text: '¿Cuánto tiempo se tarda en llegar allí?', pronunciation: 'Kwan-to tyem-po se tar-da en ye-gar a-yee?' },
      Japanese: { text: 'そこまでどのくらい時間がかかりますか？', pronunciation: 'Soko made dono kurai jikan ga kakarimasu ka?' },
    },
  },

  // Shopping
  {
    category: 'Shopping',
    original: 'How much does this cost?',
    translations: {
      Telugu: { text: 'దీని ధర ఎంత?', pronunciation: 'Deeni dhara entha?' },
      Hindi: { text: 'इसकी कीमत कितनी है?', pronunciation: 'Iski keemat kitni hai?' },
      Tamil: { text: 'இதன் விலை என்ன?', pronunciation: 'Idhan vilai enna?' },
      Kannada: { text: 'ಇದರ ಬೆಲೆ ಎಷ್ಟು?', pronunciation: 'Idara bele eshtu?' },
      Malayalam: { text: 'ഇതിന് എത്ര രൂപയാണ്?', pronunciation: 'Ithinu ethra roopayanu?' },
      French: { text: 'Combien coûte ceci ?', pronunciation: 'Kohm-byen koot suh-see?' },
      Spanish: { text: '¿Cuánto cuesta esto?', pronunciation: 'Kwan-to kwes-ta es-to?' },
      Japanese: { text: 'これはいくらですか？', pronunciation: 'Kore wa ikura desu ka?' },
    },
  },
  {
    category: 'Shopping',
    original: 'Do you accept credit cards or digital payments?',
    translations: {
      Telugu: { text: 'మీరు కార్డులు లేదా డిజిటల్ చెల్లింపులు అంగీకరిస్తారా?', pronunciation: 'Meeru cardulu leda digital chellimpulu angeekaristara?' },
      Hindi: { text: 'क्या आप कार्ड या डिजिटल भुगतान स्वीकार करते हैं?', pronunciation: 'Kya aap card ya digital bhugtan sweekar karte hain?' },
      Tamil: { text: 'நீங்கள் கார்டு அல்லது டிஜிட்டல் பணம் ஏற்பீர்களா?', pronunciation: 'Neengal card alladhu digital panam erpeergala?' },
      French: { text: 'Acceptez-vous les cartes bancaires ?', pronunciation: 'Ak-sep-tay voo lay kart bahn-kehr?' },
      Spanish: { text: '¿Aceptan tarjetas de crédito?', pronunciation: 'A-sep-tan tar-he-tas de kre-dee-to?' },
      Japanese: { text: 'クレジットカードは使えますか？', pronunciation: 'Kurejitto kaado wa tsukaemasu ka?' },
    },
  },
  {
    category: 'Shopping',
    original: 'Could you give me a smaller size?',
    translations: {
      Telugu: { text: 'దీనిలో చిన్న సైజు ఉందా?', pronunciation: 'Deenilo chinna size unda?' },
      Hindi: { text: 'क्या इसमें छोटा साइज़ मिल सकता है?', pronunciation: 'Kya ismein chhota size mil sakta hai?' },
      Tamil: { text: 'இதில் சிறிய அளவு கிடைக்குமா?', pronunciation: 'Idhil siriya alavu kidaikkuma?' },
      French: { text: 'Avez-vous une taille plus petite ?', pronunciation: 'Ah-vay voo oon tahy ploo puh-teet?' },
      Spanish: { text: '¿Tiene una talla más pequeña?', pronunciation: 'Tye-ne oo-na ta-ya mas pe-ke-nya?' },
      Japanese: { text: 'もう少し小さいサイズはありますか？', pronunciation: 'Mou sukoshi chiisai saizu wa arimasu ka?' },
    },
  },

  // Directions
  {
    category: 'Directions',
    original: 'Where is the nearest metro or bus station?',
    translations: {
      Telugu: { text: 'దగ్గరలోని మెట్రో లేదా బస్సు స్టేషన్ ఎక్కడ ఉంది?', pronunciation: 'Daggaraloni metro leda bus station ekkada undi?' },
      Hindi: { text: 'सबसे नज़दीकी मेट्रो या बस स्टेशन कहाँ है?', pronunciation: 'Sabse nazdeeki metro ya bus station kahan hai?' },
      Tamil: { text: 'அருகிலுள்ள மெட்ரோ அல்லது பேருந்து நிலையம் எங்கே உள்ளது?', pronunciation: 'Arugilulla metro alladhu perundhu nilaiyam enge ulladhu?' },
      French: { text: 'Où est la station de métro la plus proche ?', pronunciation: 'Oo eh lah stah-syon duh may-troh lah ploo prosh?' },
      Spanish: { text: '¿Dónde está la estación más cercana?', pronunciation: 'Don-de es-ta la es-ta-syon mas ser-ka-na?' },
      Japanese: { text: '一番近い駅はどこですか？', pronunciation: 'Ichiban chikai eki wa doko desu ka?' },
    },
  },
  {
    category: 'Directions',
    original: 'Could you show me on this map?',
    translations: {
      Telugu: { text: 'దయచేసి ఈ మ్యాప్‌లో చూపించగలరా?', pronunciation: 'Dayachesi ee map lo choopinchagalara?' },
      Hindi: { text: 'क्या आप मुझे इस नक्शे पर दिखा सकते हैं?', pronunciation: 'Kya aap mujhe is nakshe par dikha sakte hain?' },
      Tamil: { text: 'இந்த வரைபடத்தில் காட்ட முடியுமா?', pronunciation: 'Indha varaipadaththil kaatta mudiyuma?' },
      French: { text: 'Pouvez-vous me montrer sur cette carte ?', pronunciation: 'Poo-vay voo muh mohn-tray soor set kart?' },
      Spanish: { text: '¿Puede mostrarme en este mapa?', pronunciation: 'Pwe-de mos-trar-me en es-te ma-pa?' },
      Japanese: { text: 'この地図で教えていただけますか？', pronunciation: 'Kono chizu de oshiete itadakemasu ka?' },
    },
  },
  {
    category: 'Directions',
    original: 'Is it within walking distance?',
    translations: {
      Telugu: { text: 'అది నడిచి వెళ్ళేంత దూరంలో ఉందా?', pronunciation: 'Adi nadichi vellentha dooramlo unda?' },
      Hindi: { text: 'क्या यह पैदल जाने की दूरी पर है?', pronunciation: 'Kya yah paidal jaane ki doori par hai?' },
      Tamil: { text: 'நடந்து செல்லும் தூரத்தில் உள்ளதா?', pronunciation: 'Nadandhu sellum dhooraththil ulladha?' },
      French: { text: 'Est-ce accessible à pied ?', pronunciation: 'Es ak-seh-see-bluh ah pyay?' },
      Spanish: { text: '¿Se puede llegar caminando?', pronunciation: 'Se pwe-de ye-gar ka-mee-nan-do?' },
      Japanese: { text: '歩いて行ける距離ですか？', pronunciation: 'Aruite ikeru kyori desu ka?' },
    },
  },

  // Emergency
  {
    category: 'Emergency',
    original: 'Please help me, it is an emergency.',
    translations: {
      Telugu: { text: 'దయచేసి సహాయం చేయండి, ఇది అత్యవసర పరిస్థితి.', pronunciation: 'Dayachesi sahayam cheyandi, idi atyavasara paristhiti.' },
      Hindi: { text: 'कृपया मेरी मदद करें, यह एक आपात स्थिति है।', pronunciation: 'Kripaya meri madad karen, yah ek aapaat sthiti hai.' },
      Tamil: { text: 'தயவுசெய்து உதவுங்கள், இது அவசர நிலை.', pronunciation: 'Dayavuseydhu udhavungal, idhu avasara nilai.' },
      French: { text: 'Aidez-moi s’il vous plaît, c’est une urgence.', pronunciation: 'Eh-day mwah seel voo play, set oon oor-zhahns.' },
      Spanish: { text: 'Por favor ayúdeme, es una emergencia.', pronunciation: 'Por fa-vor a-yoo-de-me, es oo-na e-mer-hen-sya.' },
      Japanese: { text: '助けてください、緊急です。', pronunciation: 'Tasukete kudasai, kinkyuu desu.' },
    },
  },
  {
    category: 'Emergency',
    original: 'I lost my passport and wallet.',
    translations: {
      Telugu: { text: 'నా పాస్‌పోర్ట్ మరియు పర్సు పోయాయి.', pronunciation: 'Naa passport mariyu purse poyayi.' },
      Hindi: { text: 'मेरा पासपोर्ट और बटुआ खो गया है।', pronunciation: 'Mera passport aur batua kho gaya hai.' },
      Tamil: { text: 'என் பாஸ்போர்ட் மற்றும் பணப்பை தொலைந்துவிட்டது.', pronunciation: 'En passport matrum panappai tholaindhuvittadhu.' },
      French: { text: 'J’ai perdu mon passeport et mon portefeuille.', pronunciation: 'Zhay pehr-doo mohn pahs-por ay mohn port-fuhy.' },
      Spanish: { text: 'Perdí mi pasaporte y mi cartera.', pronunciation: 'Per-dee mee pa-sa-por-te y mee kar-te-ra.' },
      Japanese: { text: 'パスポートと財布をなくしました。', pronunciation: 'Pasupooto to saifu o nakushimashita.' },
    },
  },
  {
    category: 'Emergency',
    original: 'Please call the police.',
    translations: {
      Telugu: { text: 'దయచేసి పోలీసులకు ఫోన్ చేయండి.', pronunciation: 'Dayachesi police-ulaku phone cheyandi.' },
      Hindi: { text: 'कृपया पुलिस को बुलाइए।', pronunciation: 'Kripaya police ko bulaiye.' },
      Tamil: { text: 'தயவுசெய்து காவல்துறையை அழைக்கவும்.', pronunciation: 'Dayavuseydhu kaavalthuraiyai azhaikkavum.' },
      French: { text: 'Appelez la police, s’il vous plaît.', pronunciation: 'Ah-puh-lay lah poh-lees, seel voo play.' },
      Spanish: { text: 'Por favor, llame a la policía.', pronunciation: 'Por fa-vor, ya-me a la po-lee-see-a.' },
      Japanese: { text: '警察を呼んでください。', pronunciation: 'Keisatsu o yonde kudasai.' },
    },
  },

  // Medical Assistance
  {
    category: 'Medical Assistance',
    original: 'Where is the nearest hospital or clinic?',
    translations: {
      Telugu: { text: 'దగ్గరలోని ఆసుపత్రి ఎక్కడ ఉంది?', pronunciation: 'Daggaraloni aasupatri ekkada undi?' },
      Hindi: { text: 'सबसे नज़दीकी अस्पताल कहाँ है?', pronunciation: 'Sabse nazdeeki aspataal kahan hai?' },
      Tamil: { text: 'அருகிலுள்ள மருத்துவமனை எங்கே உள்ளது?', pronunciation: 'Arugilulla maruththuvamanai enge ulladhu?' },
      French: { text: 'Où est l’hôpital le plus proche ?', pronunciation: 'Oo eh loh-pee-tal luh ploo prosh?' },
      Spanish: { text: '¿Dónde está el hospital más cercano?', pronunciation: 'Don-de es-ta el os-pee-tal mas ser-ka-no?' },
      Japanese: { text: '一番近い病院はどこですか？', pronunciation: 'Ichiban chikai byouin wa doko desu ka?' },
    },
  },
  {
    category: 'Medical Assistance',
    original: 'I need a pharmacy.',
    translations: {
      Telugu: { text: 'నాకు మందుల దుకాణం కావాలి.', pronunciation: 'Naaku mandula dukanam kavali.' },
      Hindi: { text: 'मुझे दवा की दुकान चाहिए।', pronunciation: 'Mujhe dawa ki dukaan chahiye.' },
      Tamil: { text: 'எனக்கு மருந்தகம் தேவை.', pronunciation: 'Enakku marundhagam thevai.' },
      French: { text: 'J’ai besoin d’une pharmacie.', pronunciation: 'Zhay buh-zwan doon far-mah-see.' },
      Spanish: { text: 'Necesito una farmacia.', pronunciation: 'Ne-se-see-to oo-na far-ma-sya.' },
      Japanese: { text: '薬局に行きたいです。', pronunciation: 'Yakkyoku ni ikitai desu.' },
    },
  },
  {
    category: 'Medical Assistance',
    original: 'I am feeling unwell and have a fever.',
    translations: {
      Telugu: { text: 'నాకు ఆరోగ్యం బాగాలేదు, జ్వరంగా ఉంది.', pronunciation: 'Naaku arogyam bagaledu, jwaranga undi.' },
      Hindi: { text: 'मेरी तबीयत ठीक नहीं है और मुझे बुखार है।', pronunciation: 'Meri tabiyat theek nahin hai aur mujhe bukhar hai.' },
      Tamil: { text: 'எனக்கு உடல்நிலை சரியில்லை, காய்ச்சல் உள்ளது.', pronunciation: 'Enakku udalnilai sariyillai, kaaichal ulladhu.' },
      French: { text: 'Je ne me sens pas bien et j’ai de la fièvre.', pronunciation: 'Zhuh nuh muh sahn pah byen ay zhay duh lah fyeh-vruh.' },
      Spanish: { text: 'No me siento bien y tengo fiebre.', pronunciation: 'No me syen-to byen y ten-go fye-bre.' },
      Japanese: { text: '体調が悪く、熱があります。', pronunciation: 'Taichou ga waruku, netsu ga arimasu.' },
    },
  },

  // Airport
  {
    category: 'Airport',
    original: 'Where is the check-in counter for my flight?',
    translations: {
      Telugu: { text: 'నా విమానం చెక్-ఇన్ కౌంటర్ ఎక్కడ ఉంది?', pronunciation: 'Naa vimanam check-in counter ekkada undi?' },
      Hindi: { text: 'मेरी फ़्लाइट का चेक-इन काउंटर कहाँ है?', pronunciation: 'Meri flight ka check-in counter kahan hai?' },
      Tamil: { text: 'என் விமானத்திற்கான செக்-இன் கவுண்டர் எங்கே?', pronunciation: 'En vimanaththirkaana check-in counter enge?' },
      French: { text: 'Où est le comptoir d’enregistrement pour mon vol ?', pronunciation: 'Oo eh luh kohn-twar dahn-ruh-zhees-truh-mahn poor mohn vohl?' },
      Spanish: { text: '¿Dónde está el mostrador de facturación?', pronunciation: 'Don-de es-ta el mos-tra-dor de fak-too-ra-syon?' },
      Japanese: { text: '搭乗手続きのカウンターはどこですか？', pronunciation: 'Toujou tetsuzuki no kauntaa wa doko desu ka?' },
    },
  },
  {
    category: 'Airport',
    original: 'Which gate does this flight depart from?',
    translations: {
      Telugu: { text: 'ఈ విమానం ఏ గేటు నుండి బయలుదేరుతుంది?', pronunciation: 'Ee vimanam e gate nundi bayaluderuthundi?' },
      Hindi: { text: 'यह फ़्लाइट किस गेट से रवाना होगी?', pronunciation: 'Yah flight kis gate se ravaana hogi?' },
      Tamil: { text: 'இந்த விமானம் எந்த வாசலில் இருந்து புறப்படும்?', pronunciation: 'Indha vimanam endha vaasalil irundhu purappadum?' },
      French: { text: 'De quelle porte part ce vol ?', pronunciation: 'Duh kel port par suh vohl?' },
      Spanish: { text: '¿De qué puerta sale este vuelo?', pronunciation: 'De ke pwer-ta sa-le es-te bwe-lo?' },
      Japanese: { text: 'この便は何番ゲートから出発しますか？', pronunciation: 'Kono bin wa nanban geeto kara shuppatsu shimasu ka?' },
    },
  },
  {
    category: 'Airport',
    original: 'Where is the baggage claim area?',
    translations: {
      Telugu: { text: 'లగేజీ తీసుకునే ప్రాంతం ఎక్కడ ఉంది?', pronunciation: 'Luggage teesukune prantham ekkada undi?' },
      Hindi: { text: 'सामान लेने का क्षेत्र कहाँ है?', pronunciation: 'Samaan lene ka kshetra kahan hai?' },
      Tamil: { text: 'உடைமைகளைப் பெறும் இடம் எங்கே?', pronunciation: 'Udaimaigalai perum idam enge?' },
      French: { text: 'Où se trouve la zone de retrait des bagages ?', pronunciation: 'Oo suh troov lah zohn duh ruh-treh day bah-gazh?' },
      Spanish: { text: '¿Dónde está la recogida de equipajes?', pronunciation: 'Don-de es-ta la re-ko-hee-da de e-kee-pa-hes?' },
      Japanese: { text: '手荷物受取所はどこですか？', pronunciation: 'Tenimotsu uketorijo wa doko desu ka?' },
    },
  },

  // Train Station
  {
    category: 'Train Station',
    original: 'Which platform does the train arrive on?',
    translations: {
      Telugu: { text: 'రైలు ఏ ప్లాట్‌ఫారమ్‌పైకి వస్తుంది?', pronunciation: 'Railu e platform paiki vasthundi?' },
      Hindi: { text: 'ट्रेन किस प्लेटफ़ॉर्म पर आएगी?', pronunciation: 'Train kis platform par aayegi?' },
      Tamil: { text: 'ரயில் எந்த நடைமேடைக்கு வரும்?', pronunciation: 'Rayil endha nadaimedaikku varum?' },
      French: { text: 'Sur quel quai arrive le train ?', pronunciation: 'Soor kel kay ah-reev luh tran?' },
      Spanish: { text: '¿A qué andén llega el tren?', pronunciation: 'A ke an-den ye-ga el tren?' },
      Japanese: { text: '電車は何番ホームに到着しますか？', pronunciation: 'Densha wa nanban hoomu ni touchaku shimasu ka?' },
    },
  },
  {
    category: 'Train Station',
    original: 'I would like one ticket to the central station.',
    translations: {
      Telugu: { text: 'సెంట్రల్ స్టేషన్‌కు ఒక టికెట్ ఇవ్వండి.', pronunciation: 'Central station-ku oka ticket ivvandi.' },
      Hindi: { text: 'मुझे सेंट्रल स्टेशन का एक टिकट चाहिए।', pronunciation: 'Mujhe central station ka ek ticket chahiye.' },
      Tamil: { text: 'சென்ட்ரல் நிலையத்திற்கு ஒரு டிக்கெட் கொடுங்கள்.', pronunciation: 'Central nilaiyaththirku oru ticket kodungal.' },
      French: { text: 'Je voudrais un billet pour la gare centrale.', pronunciation: 'Zhuh voo-dreh uhn bee-yeh poor lah gar sahn-tral.' },
      Spanish: { text: 'Quisiera un billete a la estación central.', pronunciation: 'Kee-sye-ra oon bee-ye-te a la es-ta-syon sen-tral.' },
      Japanese: { text: '中央駅までの切符を1枚ください。', pronunciation: 'Chuuou-eki made no kippu o ichimai kudasai.' },
    },
  },
  {
    category: 'Train Station',
    original: 'Is this train going to the downtown area?',
    translations: {
      Telugu: { text: 'ఈ రైలు నగర మధ్యభాగానికి వెళుతుందా?', pronunciation: 'Ee railu nagara madhyabhaganiki veluthunda?' },
      Hindi: { text: 'क्या यह ट्रेन शहर के मुख्य क्षेत्र की ओर जा रही है?', pronunciation: 'Kya yah train shahar ke mukhya kshetra ki oor ja rahi hai?' },
      Tamil: { text: 'இந்த ரயில் நகரின் மையப்பகுதிக்குச் செல்கிறதா?', pronunciation: 'Indha rayil nagarin maiyappagudhikkuch selgiradha?' },
      French: { text: 'Ce train va-t-il vers le centre-ville ?', pronunciation: 'Suh tran vah-teel vehr luh sahn-truh-veel?' },
      Spanish: { text: '¿Este tren va hacia el centro?', pronunciation: 'Es-te tren ba a-sya el sen-tro?' },
      Japanese: { text: 'この電車は市街地に行きますか？', pronunciation: 'Kono densha wa shigaichi ni ikimasu ka?' },
    },
  },
];

export function seedTravelPhrases() {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO travel_phrases (category, source_lang, target_lang, original_phrase, translation, pronunciation)
    VALUES (?, 'English', ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const row of BASE_PHRASES) {
      for (const [lang, info] of Object.entries(row.translations)) {
        insert.run(row.category, lang, row.original, info.text, info.pronunciation);
      }
    }
  });

  tx();
}
