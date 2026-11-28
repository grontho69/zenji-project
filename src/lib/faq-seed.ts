// Store knowledge base. This is seeded into the `faqs` table of the database
// and is what the chat agent searches. Edit here (or directly in the DB) to
// change what the assistant says. `keywords` are comma separated and include
// Banglish (romanized Bangla) so customers can write naturally.

export interface FaqSeed {
  id: string;
  topic: string;
  keywords: string;
  question: string;
  answer_en: string;
  answer_bn: string;
}

export const FAQ_SEED: FaqSeed[] = [
  {
    id: 'shipping-time',
    topic: 'delivery',
    keywords:
      'delivery,deliver,delivered,shipping time,ship,shipped,dispatch,how long,how many days,days,arrive,when will,eta,kotodin,koto din,kobe pabo,kobe pathabe,kobe asbe,pabo,pathabo,pathaben,deliver hobe,delivery time,shomoy,somoy,কত দিন,ডেলিভারি,কবে পাব',
    question: 'How long does delivery take?',
    answer_en:
      'Every order is dispatched within 24 hours. After dispatch: US & EU orders take 2–4 business days via DHL Express; Asia & international orders take 3–5 business days with tracking. Your exact estimated delivery date is shown on your order confirmation (and I can look it up if you give me your order number and email).',
    answer_bn:
      'Prottek order 24 ghontar moddhe dispatch hoy. Dispatch er por US & EU te 2–4 business day (DHL Express), ar Bangladesh shoho Asia & international e 3–5 business day lage (tracking shoho). Apnar order number ar email dile ami exact delivery date bole dite pari.',
  },
  {
    id: 'shipping-cost',
    topic: 'delivery',
    keywords:
      'shipping cost,shipping fee,shipping charge,delivery charge,delivery fee,delivery cost,free shipping,free delivery,shipping price,charge,courier charge,delivery charge koto,free delivery ache,shipping koto,চার্জ,ডেলিভারি চার্জ',
    question: 'How much is shipping? Is there free shipping?',
    answer_en:
      'Shipping is a flat $15. Orders with a subtotal of $120 or more (before any promo code) get complimentary priority express shipping worldwide.',
    answer_bn:
      'Shipping charge flat $15. Subtotal $120 ba tar beshi hole (promo code er age) worldwide free priority express shipping paben.',
  },
  {
    id: 'returns',
    topic: 'returns',
    keywords:
      'return,returns,refund,money back,send back,ferot,ferat,ferot dibo,ferot dewa,taka ferot,change korte,ফেরত,রিটার্ন',
    question: 'What is the return policy?',
    answer_en:
      'You have a 14-day return window. Items must be unwashed and the cryptographic NFC security tag must still be intact. Tell us your order number to start a return.',
    answer_bn:
      '14 diner moddhe return kora jabe. Jamata unwashed hote hobe ar NFC security tag intact thakte hobe. Return shuru korte order number janaben.',
  },
  {
    id: 'exchange',
    topic: 'returns',
    keywords:
      'exchange,swap,wrong size,size change,change size,size exchange,resize,size choto,size boro,size hoyni,size bodlano,বদল',
    question: 'Can I exchange my size?',
    answer_en:
      'Yes – a complimentary size exchange is included with every order (subject to availability, since drops are limited and never restocked).',
    answer_bn:
      'Ji, prottek order e free size exchange ache (stock thakle). Drop limited, restock hoy na, tai size available thakte hobe.',
  },
  {
    id: 'sizing',
    topic: 'sizing',
    keywords:
      'size guide,sizing,size chart,fit,fits,will it fit,measurement,measurements,chest,length,shoulder,which size,what size,fit guide,size lagbe,kon size,size koto,mapjok,map,সাইজ',
    question: 'What sizes are available and how do they fit?',
    answer_en:
      'Sizes run S–XL. Chest (in / cm): S 46" / 117, M 48" / 122, L 50" / 127, XL 52" / 132. Length: S 28" / 71, M 29" / 74, L 30" / 76, XL 31" / 79. Shoulder: S 22" / 56, M 23" / 58, L 24" / 61, XL 25" / 63. Pieces are cut oversized/boxy, so you can usually take your normal size for the intended look, or size down for a closer fit. Each product page also has a Fit & Size Guide.',
    answer_bn:
      'Size S–XL. Chest (inch / cm): S 46" / 117, M 48" / 122, L 50" / 127, XL 52" / 132. Length: S 28", M 29", L 30", XL 31". Shoulder: S 22", M 23", L 24", XL 25". Jamagulo oversized/boxy cut, tai normal size nile oversized look pabe, closer fit chaile ekta size choto nin. Product page e Fit & Size Guide o ache.',
  },
  {
    id: 'payment',
    topic: 'payment',
    keywords:
      'payment,pay,paying,cash on delivery,cod,card,bkash,nagad,bikash,upi,paypal,how to pay,taka dibo,payment method,payment kivabe,kivabe pay,টাকা,পেমেন্ট',
    question: 'How can I pay?',
    answer_en:
      'Orders are currently placed as Cash on Delivery – you pay when your parcel arrives. Prices are in USD, and taxes & duties are already included (nothing extra at the door).',
    answer_bn:
      'Ekhon order Cash on Delivery te hoy – parcel hate peye taka dite hobe. Dam USD te, tax ar duties age thekei included (dorjay extra kichu dite hobe na).',
  },
  {
    id: 'tax',
    topic: 'payment',
    keywords:
      'tax,taxes,duty,duties,customs,vat,import duty,extra charge,hidden charge,tax lagbe,শুল্ক',
    question: 'Are taxes or customs duties extra?',
    answer_en: 'No. Taxes and duties are pre-paid and included in the price you see – no surprise charges on delivery.',
    answer_bn: 'Na. Tax ar duties age thekei included, delivery te kono extra charge nai.',
  },
  {
    id: 'order-process',
    topic: 'ordering',
    keywords:
      'how to order,how do i order,place order,place an order,buy,purchase,checkout,order korbo,order korte,order kivabe,kibhabe order,kinbo,kinte chai,kivabe kinbo,অর্ডার করব',
    question: 'How do I place an order?',
    answer_en:
      '1) Pick a product and size and tap "Add to Bag". 2) Open the bag and tap "Proceed to Checkout". 3) Fill in your name, email, phone and delivery address. 4) Confirm – you instantly get an order number (like ZNJ-123456) with your estimated delivery date. Keep that number and your email to track the order here in chat.',
    answer_bn:
      '1) Product ar size select kore "Add to Bag" din. 2) Bag khule "Proceed to Checkout" din. 3) Nam, email, phone ar address din. 4) Confirm korle sathe sathe order number (jemon ZNJ-123456) ar estimated delivery date paben. Ei number ar email diye ekhane chat e order track korte parben.',
  },
  {
    id: 'tracking',
    topic: 'orders',
    keywords:
      'track,tracking,track my order,where is my order,order status,tracking number,parcel,kothay,ordar kothay,order kothay,order status ki,courier,পার্সেল,কোথায়',
    question: 'How do I track my order?',
    answer_en:
      'Send me your order number (like ZNJ-123456) together with the email you used at checkout and I will show your live status. Once an order ships it also gets a tracking number.',
    answer_bn:
      'Apnar order number (jemon ZNJ-123456) ar checkout e deya email pathan, ami live status dekhiye debo. Order ship hole tracking number o paben.',
  },
  {
    id: 'cancellation',
    topic: 'orders',
    keywords:
      'cancel,cancellation,cancel order,cancel korbo,cancel korte,order cancel,batil,বাতিল,change order,edit order,address change,address bodlabo',
    question: 'Can I cancel or change my order?',
    answer_en:
      'Orders can be cancelled or edited only before they ship (they dispatch within 24 hours), so contact us immediately with your order number. Once shipped, you can still return the items within 14 days (unwashed, NFC tag intact).',
    answer_bn:
      'Order ship howar age (24 ghontar moddhe) cancel ba edit kora jay, tai taratari order number shoho janan. Ship hoye gele 14 diner moddhe return kora jabe (unwashed, NFC tag intact).',
  },
  {
    id: 'authenticity',
    topic: 'product',
    keywords:
      'authentic,authenticity,original,fake,genuine,nfc,serial,real,asol,original kina,authentic kina,নকল,আসল',
    question: 'Are ZENJI pieces authentic? What is the NFC chip?',
    answer_en:
      'Every garment includes a cryptographic NFC chip woven into the sleeve cuff and a serialized ZENJI woven label on the hem. Scan the chip with any smartphone to verify its unique serial and drop provenance.',
    answer_bn:
      'Prottek jamay sleeve cuff e NFC chip ar hem e serialized ZENJI woven label thake. Je kono smartphone diye scan kore unique serial ar drop verify korte parben.',
  },
  {
    id: 'restock',
    topic: 'product',
    keywords:
      'restock,back in stock,sold out,again available,abar,abar ashbe,abar pabo,limited,out of stock,শেষ',
    question: 'Will sold-out items be restocked?',
    answer_en:
      'No – every drop is strictly limited and there are no restocks, ever. Once a piece sells out it enters permanent vault status.',
    answer_bn:
      'Na – prottek drop limited, kono restock hoy na. Sold out hole oita permanently vault e chole jay.',
  },
  {
    id: 'promo',
    topic: 'discount',
    keywords:
      'promo,promo code,coupon,discount code,voucher,code,zenji10,offer code,discount,offer,sale,chhar,discount ache,offer ache,coupon code,ছাড়,ডিসকাউন্ট',
    question: 'Are there any promo codes or sales?',
    answer_en:
      'Use code ZENJI10 in the bag for 10% off your order. Several tees are also on sale at 15% off – ask me "what is on sale?" to see them.',
    answer_bn:
      'Bag e ZENJI10 code ditle order e 10% discount paben. Kichu tee 15% sale e ache – "sale e ki ki ache" likhe jiggesh korun.',
  },
  {
    id: 'fabric-care',
    topic: 'product',
    keywords:
      'fabric,material,cotton,gsm,heavyweight,wash,washing,care,shrink,shrinkage,quality,kapor,kapor er quality,kemon,ধোয়া',
    question: 'What are the fabrics like and how do I care for them?',
    answer_en:
      'Pieces are made from 320–520 GSM heavyweight textiles (100% combed cotton on the tees, with a vintage stone-wash). They are built for zero shrinkage and longevity – wash cold, inside out, and hang or lay flat to dry to protect the prints.',
    answer_bn:
      'Jamagulo 320–520 GSM heavyweight kapore toiri (tee gulo 100% combed cotton, vintage stone-wash shoho). Shrinkage nai. Thanda pani te ultay kore dhubein ar jhulie ba mele shukan jate print thik thake.',
  },
  {
    id: 'contact',
    topic: 'support',
    keywords:
      'contact,support,help,human,agent,customer care,customer service,call,phone number,email us,complain,complaint,problem,issue,damaged,wrong item,defective,shomossha,obhijog,যোগাযোগ',
    question: 'How do I contact support?',
    answer_en:
      'I can help with products, prices, stock, delivery times and order status right here. For complaints, damaged or wrong items, reply with your order number and email and describe the problem – the ZENJI team will follow up on your order.',
    answer_bn:
      'Product, dam, stock, delivery ar order status niye ami ekhanei help korte pari. Complain, damaged ba vul item hole order number, email shoho shomossha ta likhe janan – ZENJI team follow up korbe.',
  },
  {
    id: 'about',
    topic: 'brand',
    keywords:
      'about,who are you,zenji,brand,story,japan,tokyo,anime,drop 001,drop,kara tora,tomra ke,ke tomra,ব্র্যান্ড',
    question: 'What is ZENJI?',
    answer_en:
      'ZENJI (ゼンジ) is an anime-inspired streetwear label from Tokyo & Australia – heavyweight garments, Japanese-inspired artwork and strictly limited drops. Our current release is DROP 001.',
    answer_bn:
      'ZENJI (ゼンジ) Tokyo & Australia r anime-inspired streetwear brand – heavyweight jama, Japanese-style artwork ar strictly limited drop. Ekhon DROP 001 cholche.',
  },
];
