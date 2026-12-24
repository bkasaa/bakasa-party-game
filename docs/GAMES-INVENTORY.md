# جرد الـ37 لعبة — v3.3.0

فحص ثابت من الكود (2026-12-24): كل لعبة في الكتالوج مربوطة بشاشة في `src/App.tsx`،
مفيش أزرار ميتة (`onClick` فاضي = 0) ولا TODO/FIXME. كل مكوّن لعبة فيه مسار خروج
ومسار إعادة/جولة جديدة أو شاشة نتيجة، ما عدا محكمة الصحاب (جلسة مفتوحة بالتصميم:
سحب عقاب/سؤال والخروج من الشريط العلوي).

## ألعاب القعدة (15) — `src/data/gameData.ts`
الجاسوس `spy/SpyGameFlow` · أسئلة القنبلة + القنبلة `bomb/BombGameFlow` ·
بدون كلام `headsup/HeadsUpGameFlow` · زووم `zoom/ZoomGameFlow` ·
خمن الكلمة واوصفها `football/FootballCharadesFlow` (وضع عام) ·
قول 3 بسرعة `football/FootballThreeGameFlow` (وضع عام) ·
رسمة في 10 ثواني `draw/DrawGameFlow` · المزور `forger/ForgerGameFlow` ·
١ في المليون `million/OneInMillionGameFlow` · محكمة الصحاب `court/CourtGameFlow` ·
تحدي الأسئلة `buzzer/BuzzerQuizGameFlow` · سكرو `cards/SkrewGameFlow` ·
بصرة `cards/BasraGameFlow` · بنك الحظ `board/BankElHazzGameFlow`

## تحدي الشاشة 2D (14) — `src/data/arcadeGames.ts`
خلاويص `KhlawisGame` · كرة القدم `SoccerGame` · كورة الشارع `StreetSoccerGame` ·
حرب الستيك مان `StickmanBattleGame` · حرب الدبابات `TankBattleGame` ·
الضرب العمياني `BlindHitGame` · إنت ورزقك `YouAndYourLuckGame` ·
برج التوازن `BalanceTowerGame` · اصطياد الدجاج `ChickenCatchGame` ·
صيد الضفادع `FrogFlyCatchGame` · سباق العربيات `RacingGame` ·
حرب الرولات `PaintFightGame` · تحدي السكاكين `KnifeHitGame` · الطيور الطائرة `HappyBirdsGame`

## قعدة اللاعيبة (8) — `src/data/footballData.ts`
جاسوس الكورة (نفس `SpyGameFlow` بفئات كروية) · كلمة السر `FootballPasswordFlow` ·
قول اسم لاعب `ClubChainGameFlow` · قول 3 لاعيبة بسرعة `FootballThreeGameFlow` ·
خمن اللاعب واوصفه `FootballCharadesFlow` · ضربات الجزاء `PenaltyShootoutFlow` ·
تحدي المزاد `FootballAuctionFlow` · إكس أو الكورة `FootballTicTacToeFlow`

## اتفحص ثابت بس (محتاج موبايل حقيقي)
إحساس اللمس والجويستيك في ألعاب 2D، ميلان بدون كلام، تقسيمة شاشة خلاويص مع 4 لاعبين،
وتوزيع البازر مع 8 لاعبين. دي في خطة البلاي تيست على جهاز فعلي قبل النشر.
