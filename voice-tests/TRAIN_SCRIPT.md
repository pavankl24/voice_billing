# Opeska voice training — recording script

This script trains Opeska's own Kannada speech model on **your** voice, across every shop
type. Read it once, then record.

## How to record
1. **One line = one recording.** Name each file with its 3-digit number: `001.m4a`, `002.m4a`, …
   Any format works: a phone voice note (m4a), a WhatsApp voice message (ogg/opus), mp3 or wav.
2. Put all the files in **`LekkaVoiceBilling\voice-tests\train\`** (make the folder if it isn't there).
   This folder is never uploaded to GitHub — your voice stays on your laptop.
3. **Speak like at the counter:** your normal speed, your normal slang, the phone where it will
   be in the shop (or earbuds). Don't read slowly or extra clearly. Small changes in your words
   are fine — but then tell me the line numbers you changed, because the model learns the exact
   words in the "Say" column.
4. Leave about half a second of silence before and after each line. No need to say the number.
5. **Noisy takes (section J):** record those lines again with a TV, music or people talking in
   the background, and name them `001-noisy.m4a`, `005-noisy.m4a`, …
6. If you make a mistake, just record that line again with the same name.

About 150 lines, 3–4 seconds each: roughly **15–20 minutes of recording** in total. You can do it
in parts; tell me when a section is done.

## A. Grocery — quantity first and item first
| # | Say | Opeska should |
|---|---|---|
| 001 | ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಕೊಡಿ (ondu kg sakkare kodi) | Sugar 1 kg |
| 002 | ಅರ್ಧ ಕೆಜಿ ಬೆಲ್ಲ (ardha kg bella) | Jaggery ½ kg |
| 003 | ಮುಕ್ಕಾಲು ಕೆಜಿ ಕಡಲೆಬೀಜ (mukkaalu kg kadalebeeja) | Groundnut ¾ kg |
| 004 | ಕಾಲು ಕೆಜಿ ಏಲಕ್ಕಿ (kaalu kg elakki) | Cardamom ¼ kg |
| 005 | ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಕೊಡಪ್ಪ (eradu kg akki kodappa) | Rice 2 kg |
| 006 | ಒಂದೂವರೆ ಕೆಜಿ ತೊಗರಿ ಬೇಳೆ (ondoovare kg togari bele) | Toor dal 1½ kg |
| 007 | ಐನೂರು ಗ್ರಾಂ ಉದ್ದಿನ ಬೇಳೆ (ainooru gram uddina bele) | Urad dal ½ kg |
| 008 | ಒಂದು ಲೀಟರ್ ಕಡಲೆಕಾಯಿ ಎಣ್ಣೆ (ondu litre kadalekaayi enne) | Groundnut oil 1 litre |
| 009 | ಅಕ್ಕಿ ಐದು ಕೆಜಿ (akki aidu kg) | Rice 5 kg |
| 010 | ಸಕ್ಕರೆ ಎರಡು ಕೆಜಿ ಹಾಕಿ (sakkare eradu kg haaki) | Sugar 2 kg |
| 011 | ಈರುಳ್ಳಿ ಒಂದು ಕೆಜಿ (eerulli ondu kg) | Onion 1 kg |
| 012 | ಎರಡು ಪ್ಯಾಕೆಟ್ ಹಾಲು ಒಂದು ಮೊಸರು (eradu packet haalu ondu mosaru) | Milk ×2, Curd ×1 |
| 013 | ಒಂದು ಬ್ರೂ ಕಾಫಿ ನೂರು ಗ್ರಾಂ (ondu bru coffee nooru gram) | Bru coffee 100 g |
| 014 | ಎರಡು ಮ್ಯಾಗಿ ಒಂದು ಗುಡ್ ಡೇ (eradu maggi ondu good day) | Maggi ×2, Good Day ×1 |
| 015 | ಹತ್ತು ರೂಪಾಯಿ ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು (hattu rupaayi kottambari soppu) | Coriander ₹10 worth |
| 016 | ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಹಸಿಮೆಣಸಿನಕಾಯಿ (ippattu rupaayi hasimenasinakaayi) | Green chilli ₹20 worth |
| 017 | ಒಂದು ಕೆಜಿ ಗೋಧಿ ಹಿಟ್ಟು ಅರ್ಧ ಕೆಜಿ ರವೆ (ondu kg godhi hittu ardha kg rave) | Atta 1 kg, Rava ½ kg |
| 018 | ಎರಡು ಕೆಜಿ ರಾಗಿ ಒಂದು ಕೆಜಿ ಅವಲಕ್ಕಿ (eradu kg raagi ondu kg avalakki) | Ragi 2 kg, Poha 1 kg |
| 019 | ಒಂದು ಟಾಟಾ ಉಪ್ಪು (ondu Tata uppu) | Salt ×1 |
| 020 | ಆರು ಮೊಟ್ಟೆ ಕೊಡಿ (aaru motte kodi) | Egg ×6 |
| 021 | ಮೂರು ಬ್ರೆಡ್ ಎರಡು ಲಕ್ಸ್ ಸೋಪ್ (mooru bread eradu Lux soap) | Bread ×3, Lux ×2 |
| 022 | ಒಂದು ರೆಡ್ ಲೇಬಲ್ ಟೀ ಪುಡಿ ಇನ್ನೂರೈವತ್ತು ಗ್ರಾಂ (ondu Red Label tea pudi innooraivattu gram) | Red Label 250 g |
| 023 | ಆಲೂಗಡ್ಡೆ ಒಂದು ಕೆಜಿ ಟೊಮೆಟೊ ಅರ್ಧ ಕೆಜಿ (aalugadde ondu kg tomato ardha kg) | Potato 1 kg, Tomato ½ kg |
| 024 | ಎರಡು ಲೀಟರ್ ಗೋಲ್ಡ್ ವಿನ್ನರ್ ಎಣ್ಣೆ (eradu litre Gold Winner enne) | Gold Winner 1 litre ×2 |
| 025 | ಒಂದು ಕೆಜಿ ಕಡಲೆ ಬೇಳೆ ಅರ್ಧ ಕೆಜಿ ಹೆಸರು ಬೇಳೆ (ondu kg kadale bele ardha kg hesaru bele) | Chana dal 1 kg, Moong dal ½ kg |
| 026 | ಅಣ್ಣ ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಮತ್ತೆ ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು (anna ondu kg sakkare matte ondu packet haalu) | Sugar 1 kg, Milk ×1 |
| 027 | ನೂರು ಗ್ರಾಂ ಏಲಕ್ಕಿ ಐವತ್ತು ಗ್ರಾಂ ಲವಂಗ (nooru gram elakki aivattu gram lavanga) | Cardamom 100 g, Cloves 50 g |
| 028 | ಒಂದು ಕೊತಾಸ್ ಕಾಫಿ ಐನೂರು ಗ್ರಾಂ (ondu Cothas coffee ainooru gram) | Cothas 500 g |
| 029 | ಮೂರು ಪಾರ್ಲೆ ಜಿ ಹತ್ತು ರೂಪಾಯಿದು (mooru Parle G hattu rupaayidu) | Parle-G ₹10 ×3 |
| 030 | ಕಾಲು ಕೆಜಿ ಶುಂಠಿ ಕಾಲು ಕೆಜಿ ಬೆಳ್ಳುಳ್ಳಿ (kaalu kg shunti kaalu kg bellulli) | Ginger ¼ kg, Garlic ¼ kg |

## B. Corrections and talking like a companion
| # | Say | Opeska should |
|---|---|---|
| 031 | ಸಕ್ಕರೆ ಬೇಡ ತೆಗಿ (sakkare beda tegi) | Remove sugar |
| 032 | ಅಕ್ಕಿ ಅರ್ಧ ಕೆಜಿ ಮಾಡೋ ಹಿಂಗೆ ಮಾಡಿ (akki ardha kg maado hinge maadi) | Rice → ½ kg |
| 033 | ಅದೇ ಅಕ್ಕಿ ಇನ್ನೊಂದು ಕೆಜಿ ಜಾಸ್ತಿ ಮಾಡಿ (ade akki innondu kg jaasti maadi) | Rice +1 kg |
| 034 | ಹಾಲು ಮೂರು ಮಾಡಿ (haalu mooru maadi) | Milk → 3 |
| 035 | ಹಾಲು ಇನ್ನೊಂದು ಹಾಕು (haalu innondu haaku) | Milk +1 |
| 036 | ಸಕ್ಕರೆ ಸ್ವಲ್ಪ ಕಮ್ಮಿ ಮಾಡಿ ಅರ್ಧ ಕೆಜಿ ಸಾಕು (sakkare swalpa kammi maadi ardha kg saaku) | Sugar → ½ kg |
| 037 | ಕೊನೆಯದು ಕ್ಯಾನ್ಸಲ್ ಮಾಡಿ (koneyadu cancel maadi) | Remove the last line |
| 038 | ಅಕ್ಕಿ ಎರಡು ಕೆಜಿ ಬೇಡ ಮೂರು ಕೆಜಿ ಮಾಡಿ (akki eradu kg beda mooru kg maadi) | Rice → 3 kg |
| 039 | ಬೆಲ್ಲ ತೆಗೆದುಬಿಡಿ ಅಣ್ಣ (bella tegedubidi anna) | Remove jaggery |
| 040 | ಸಕ್ಕರೆ ಬೆಲೆ ನಲವತ್ತೈದು ಮಾಡಿ (sakkare bele nalavattaidu maadi) | Sugar price → ₹45 |
| 041 | ಈ ಬಿಲ್ ಹೋಲ್ಡ್ ಮಾಡಿ (ee bill hold maadi) | Hold this bill |
| 042 | ಹೇಗಿದ್ದೀರಾ ಅಣ್ಣ ಚೆನ್ನಾಗಿದ್ದೀರಾ (hegiddeera anna chennaagiddeera) | Ignore (talk) |
| 043 | ನಾಳೆ ಬನ್ನಿ ಸ್ಟಾಕ್ ಬರುತ್ತೆ (naale banni stock barutte) | Ignore (talk) |
| 044 | ತೊಗರಿ ಬೇಳೆ ಎಷ್ಟು (togari bele eshtu) | Ignore on Bill (price question) |
| 045 | ಒಂದು ಅರ್ಧ ಕೆಜಿ ಗೋಧಿ ಹಿಟ್ಟು ಕೊಡು (ondu ardha kg godhi hittu kodu) | Atta ½ kg |
| 046 | ಮೊಟ್ಟೆ ಇನ್ನೆರಡು ಜಾಸ್ತಿ (motte inneradu jaasti) | Egg +2 |
| 047 | ಸಕ್ಕರೆ ಇದ್ಯಾ ಅಣ್ಣ (sakkare idya anna) | Ignore (question) |
| 048 | ಅದು ಬೇಡ ಅದರ ಬದಲು ಬೆಲ್ಲ ಕೊಡಿ ಅರ್ಧ ಕೆಜಿ (adu beda adara badalu bella kodi ardha kg) | Remove last, add jaggery ½ kg |
| 049 | ಬಸ್ ಸ್ಟಾಪ್ ಹತ್ರ ಇದೆ ಆಯ್ತಾ (bus stop hatra ide aayta) | Ignore (talk) |
| 050 | ಮೂರು ಕೆಜಿ ಅಲ್ಲ ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ (mooru kg alla eradu kg akki) | Rice 2 kg |

## C. Veg hotel / darshini
| # | Say | Opeska should |
|---|---|---|
| 051 | ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ (eradu masale dose ondu coffee) | Masala dosa ×2, Coffee ×1 |
| 052 | ಮೂರು ಪ್ಲೇಟ್ ಇಡ್ಲಿ ವಡೆ (mooru plate idli vade) | Idli vada ×3 |
| 053 | ಒಂದು ಸೆಟ್ ದೋಸೆ ಎರಡು ಟೀ (ondu set dose eradu tea) | Set dosa ×1, Tea ×2 |
| 054 | ಎರಡು ಮೀಲ್ಸ್ ಒಂದು ಮೊಸರನ್ನ (eradu meals ondu mosaranna) | Meals ×2, Curd rice ×1 |
| 055 | ಹಾಫ್ ಮೀಲ್ಸ್ ಒಂದು (half meals ondu) | Meals half ×1 |
| 056 | ಒಂದು ಖಾರಾಬಾತ್ ಒಂದು ಕೇಸರಿಬಾತ್ (ondu khaaraabaath ondu kesaribaath) | Khara bath, Kesari bath |
| 057 | ನಾಲ್ಕು ಉದ್ದಿನ ವಡೆ (naalku uddina vade) | Medu vada ×4 |
| 058 | ಎರಡು ಪೂರಿ ಒಂದು ರವೆ ಇಡ್ಲಿ (eradu poori ondu rave idli) | Poori ×2, Rava idli ×1 |
| 059 | ಒಂದು ಬಿಸಿಬೇಳೆ ಬಾತ್ ಒಂದು ಪುಳಿಯೋಗರೆ (ondu bisibele baath ondu puliyogare) | Bisi bele bath, Puliyogare |
| 060 | ಎರಡು ಮಸಾಲೆ ದೋಸೆ ಒಂದು ಕಾಫಿ ಪಾರ್ಸೆಲ್ (eradu masale dose ondu coffee parcel) | Dosa ×2, Coffee ×1, parcel on |
| 061 | ಇಲ್ಲೇ ತಿಂತಾರೆ ಪಾರ್ಸೆಲ್ ಬೇಡ (ille tintaare parcel beda) | Parcel off |
| 062 | ಮೂರು ಫಿಲ್ಟರ್ ಕಾಫಿ ಎರಡು ಬಾದಾಮಿ ಹಾಲು (mooru filter coffee eradu baadaami haalu) | Coffee ×3, Badam milk ×2 |
| 063 | ಒಂದು ಪನೀರ್ ಬಟರ್ ಮಸಾಲ ಎರಡು ಬಟರ್ ನಾನ್ (ondu paneer butter masala eradu butter naan) | Paneer butter masala, Butter naan ×2 |
| 064 | ಒಂದು ಗೋಬಿ ಮಂಚೂರಿ ಹಾಫ್ ಒಂದು ಫ್ರೈಡ್ ರೈಸ್ (ondu gobi manchuri half ondu fried rice) | Gobi half, Fried rice |
| 065 | ಎರಡು ಚಪಾತಿ ಒಂದು ದಾಲ್ ಫ್ರೈ (eradu chapaati ondu daal fry) | Chapati ×2, Dal fry |
| 066 | ಒಂದು ಪೊಂಗಲ್ ಒಂದು ಉಪ್ಪಿಟ್ಟು (ondu pongal ondu uppittu) | Pongal, Upma |
| 067 | ಎರಡು ಮಜ್ಜಿಗೆ ಒಂದು ಲೆಮನ್ ಜ್ಯೂಸ್ (eradu majjige ondu lemon juice) | Buttermilk ×2, Lemon juice |
| 068 | ಮೂರು ಬೋಂಡಾ ಎರಡು ಬಜ್ಜಿ (mooru bonda eradu bajji) | Bonda ×3, Bajji ×2 |
| 069 | ಒಂದು ವೆಜ್ ಬಿರಿಯಾನಿ ಫುಲ್ (ondu veg biryani full) | Veg biryani full |
| 070 | ಕಾಫಿ ಇನ್ನೊಂದು ಕೊಡಿ (coffee innondu kodi) | Coffee +1 |

## D. Non-veg hotel
| # | Say | Opeska should |
|---|---|---|
| 071 | ಎರಡು ಚಿಕನ್ ಬಿರಿಯಾನಿ ಹಾಫ್ (eradu chicken biryani half) | Chicken biryani half ×2 |
| 072 | ಒಂದು ಮಟನ್ ಬಿರಿಯಾನಿ ಫುಲ್ (ondu mutton biryani full) | Mutton biryani full |
| 073 | ಒಂದು ಪ್ಲೇಟ್ ಚಿಕನ್ ಕಬಾಬ್ (ondu plate chicken kabab) | Chicken kabab 1 plate |
| 074 | ಎರಡು ಪರೋಟ ಒಂದು ಚಿಕನ್ ಕರಿ (eradu parota ondu chicken curry) | Parotta ×2, Chicken curry |
| 075 | ಒಂದು ಫಿಶ್ ಫ್ರೈ ಒಂದು ಎಗ್ ರೈಸ್ (ondu fish fry ondu egg rice) | Fish fry, Egg rice |
| 076 | ಅರ್ಧ ಕೆಜಿ ಚಿಕನ್ ಕಬಾಬ್ ಪಾರ್ಸೆಲ್ (ardha kg chicken kabab parcel) | Kabab ½ kg, parcel on |
| 077 | ಮೂರು ಬಾಯಿಲ್ಡ್ ಎಗ್ (mooru boiled egg) | Boiled egg ×3 |
| 078 | ಒಂದು ಚಿಕನ್ ಫ್ರೈಡ್ ರೈಸ್ ಹಾಫ್ ಒಂದು ಚಿಲ್ಲಿ ಚಿಕನ್ (ondu chicken fried rice half ondu chilli chicken) | Fried rice half, Chilli chicken |
| 079 | ಎರಡು ಚಿಕನ್ ಲಾಲಿಪಾಪ್ ಒಂದು ಕೂಲ್ ಡ್ರಿಂಕ್ (eradu chicken lollipop ondu cool drink) | Lollipop ×2, Cool drink |
| 080 | ಒಂದು ಮಟನ್ ಚಾಪ್ಸ್ ಎರಡು ರೋಟಿ (ondu mutton chops eradu roti) | Mutton chops, Roti ×2 |
| 081 | ಒಂದು ಚಿಕನ್ ಬಿರಿಯಾನಿ ಇಲ್ಲೇ ತಿಂತಾರೆ (ondu chicken biryani ille tintaare) | Chicken biryani, parcel off |
| 082 | ಕಬಾಬ್ ಇನ್ನೊಂದು ಪ್ಲೇಟ್ ಜಾಸ್ತಿ (kabab innondu plate jaasti) | Kabab +1 plate |

## E. Street food / chaats
| # | Say | Opeska should |
|---|---|---|
| 083 | ಮೂರು ಪಾನಿ ಪುರಿ ಒಂದು ಗೋಬಿ (mooru paani puri ondu gobi) | Pani puri 3 plates, Gobi ×1 |
| 084 | ಎರಡು ಮಸಾಲ ಪುರಿ ಒಂದು ಭೇಲ್ ಪುರಿ (eradu masala puri ondu bhel puri) | Masala puri ×2, Bhel puri |
| 085 | ಒಂದು ಸೇವ್ ಪುರಿ ಒಂದು ದಹಿ ಪುರಿ (ondu sev puri ondu dahi puri) | Sev puri, Dahi puri |
| 086 | ಎರಡು ಎಗ್ ರೋಲ್ ಒಂದು ವೆಜ್ ರೋಲ್ (eradu egg roll ondu veg roll) | Egg roll ×2, Veg roll |
| 087 | ಒಂದು ಪ್ಲೇಟ್ ಮೋಮೋಸ್ (ondu plate momos) | Momos 1 plate |
| 088 | ಒಂದು ಗೋಬಿ ಮಂಚೂರಿ ಹಾಫ್ ಪಾರ್ಸೆಲ್ (ondu gobi manchuri half parcel) | Gobi half, parcel on |
| 089 | ಎರಡು ಕಬ್ಬಿನ ಹಾಲು (eradu kabbina haalu) | Sugarcane juice ×2 |
| 090 | ಮೂರು ಟೀ ಎರಡು ಸಮೋಸ (mooru tea eradu samosa) | Tea ×3, Samosa ×2 |
| 091 | ಒಂದು ಎಗ್ ಫ್ರೈಡ್ ರೈಸ್ ಒಂದು ನೂಡಲ್ಸ್ (ondu egg fried rice ondu noodles) | Egg fried rice, Noodles |
| 092 | ಎರಡು ವಡಾ ಪಾವ್ (eradu vada paav) | Vada pav ×2 |
| 093 | ಪಾನಿ ಪುರಿ ಇನ್ನೊಂದು ಪ್ಲೇಟ್ (paani puri innondu plate) | Pani puri +1 plate |
| 094 | ಒಂದು ಚಿಕನ್ ಶವರ್ಮಾ ಒಂದು ವಾಟರ್ ಬಾಟಲ್ (ondu chicken shawarma ondu water bottle) | Shawarma, Water bottle |

## F. Bakery and sweets
| # | Say | Opeska should |
|---|---|---|
| 095 | ಮೂರು ಎಗ್ ಪಫ್ಸ್ ಎರಡು ವೆಜ್ ಪಫ್ಸ್ (mooru egg puffs eradu veg puffs) | Egg puff ×3, Veg puff ×2 |
| 096 | ಅರ್ಧ ಕೆಜಿ ಮೈಸೂರು ಪಾಕ್ (ardha kg Mysore paak) | Mysore pak ½ kg |
| 097 | ಕಾಲು ಕೆಜಿ ಖಾರ ಮಿಕ್ಸ್ಚರ್ (kaalu kg khaara mixture) | Mixture ¼ kg |
| 098 | ಒಂದು ಬ್ರೆಡ್ ಎರಡು ಬನ್ (ondu bread eradu bun) | Bread, Bun ×2 |
| 099 | ಅರ್ಧ ಕೆಜಿ ಕೇಕ್ ಬ್ಲ್ಯಾಕ್ ಫಾರೆಸ್ಟ್ (ardha kg cake black forest) | Black forest cake ½ kg |
| 100 | ಆರು ಜಾಮೂನು ನಾಲ್ಕು ಲಡ್ಡು (aaru jaamoonu naalku laddu) | Jamun ×6, Laddu ×4 |
| 101 | ಕಾಲು ಕೆಜಿ ಬಾದುಷಾ (kaalu kg baadushaa) | Badusha ¼ kg |
| 102 | ಎರಡು ಕ್ರೀಮ್ ಬನ್ ಒಂದು ಹನಿ ಕೇಕ್ (eradu cream bun ondu honey cake) | Cream bun ×2, Honey cake |
| 103 | ಅರ್ಧ ಕೆಜಿ ಬೆಣ್ಣೆ ಬಿಸ್ಕೆಟ್ (ardha kg benne biscuit) | Butter biscuit ½ kg |
| 104 | ಮೈಸೂರು ಪಾಕ್ ಬೇಡ (Mysore paak beda) | Remove Mysore pak |
| 105 | ಒಂದು ಕೆಜಿ ಧಾರವಾಡ ಪೇಡ (ondu kg Dhaarawaada peda) | Dharwad peda 1 kg |
| 106 | ಎರಡು ರಸ್ಕ್ ಪ್ಯಾಕೆಟ್ (eradu rusk packet) | Rusk ×2 |

## G. Vegetables and fruits
| # | Say | Opeska should |
|---|---|---|
| 107 | ಎರಡು ಕಟ್ಟು ಕೊತ್ತಂಬರಿ ಒಂದು ಕಟ್ಟು ಪುದೀನ (eradu kattu kottambari ondu kattu pudeena) | Coriander 2 bunches, Mint 1 bunch |
| 108 | ಒಂದು ಡಜನ್ ಬಾಳೆಹಣ್ಣು (ondu dozen baalehannu) | Banana 1 dozen |
| 109 | ಒಂದು ಕೆಜಿ ಟೊಮೆಟೊ ಅರ್ಧ ಕೆಜಿ ಬೀನ್ಸ್ (ondu kg tomato ardha kg beans) | Tomato 1 kg, Beans ½ kg |
| 110 | ಹತ್ತು ರೂಪಾಯಿ ಮೆಂತ್ಯ ಸೊಪ್ಪು (hattu rupaayi mentya soppu) | Methi ₹10 worth |
| 111 | ಎರಡು ತೆಂಗಿನಕಾಯಿ (eradu tenginakaayi) | Coconut ×2 |
| 112 | ಕಾಲು ಕೆಜಿ ಹಸಿಮೆಣಸಿನಕಾಯಿ ಕಾಲು ಕೆಜಿ ಶುಂಠಿ (kaalu kg hasimenasinakaayi kaalu kg shunti) | Chilli ¼ kg, Ginger ¼ kg |
| 113 | ಒಂದು ಕೆಜಿ ಸೇಬು ಅರ್ಧ ಕೆಜಿ ದ್ರಾಕ್ಷಿ (ondu kg sebu ardha kg draakshi) | Apple 1 kg, Grapes ½ kg |
| 114 | ಒಂದು ಕೋಸು ಎರಡು ಸೌತೆಕಾಯಿ (ondu kosu eradu soutekaayi) | Cabbage ×1, Cucumber ×2 |
| 115 | ಅರ್ಧ ಕೆಜಿ ಬೆಂಡೆಕಾಯಿ ಅರ್ಧ ಕೆಜಿ ಬದನೆಕಾಯಿ (ardha kg bendekaayi ardha kg badanekaayi) | Okra ½ kg, Brinjal ½ kg |
| 116 | ಎರಡು ಕೆಜಿ ಈರುಳ್ಳಿ ಒಂದು ಕೆಜಿ ಆಲೂಗಡ್ಡೆ (eradu kg eerulli ondu kg aalugadde) | Onion 2 kg, Potato 1 kg |
| 117 | ಮೂವತ್ತು ರೂಪಾಯಿ ಕರಿಬೇವು (moovattu rupaayi karibevu) | Curry leaves ₹30 worth |
| 118 | ಆರು ಕಿತ್ತಳೆ ಹಣ್ಣು (aaru kittale hannu) | Orange ×6 |
| 119 | ಅರ್ಧ ಡಜನ್ ಬಾಳೆಹಣ್ಣು ಇನ್ನೂ ಬೇಕು (ardha dozen baalehannu innoo beku) | Banana +½ dozen |
| 120 | ಒಂದು ಕಲ್ಲಂಗಡಿ ಹಣ್ಣು (ondu kallangadi hannu) | Watermelon ×1 |

## H. Hardware
| # | Say | Opeska should |
|---|---|---|
| 121 | ಅರ್ಧ ಇಂಚು ಪೈಪ್ ಎರಡು (ardha inchu pipe eradu) | ½" pipe ×2 |
| 122 | ಹತ್ತು ಮೀಟರ್ ವೈರ್ ಒಂದೂವರೆ ಎಂಎಂ (hattu meter wire ondoovare mm) | 1.5 mm wire 10 m |
| 123 | ಒಂದು ಬಾಕ್ಸ್ ಎರಡು ಇಂಚು ಸ್ಕ್ರೂ (ondu box eradu inchu screw) | 2" screws 1 box |
| 124 | ನಾಲ್ಕು ಲೀಟರ್ ಪೇಂಟ್ ಬಿಳಿ (naalku litre paint bili) | White paint 4 L |
| 125 | ಐದು ಚೀಲ ಸಿಮೆಂಟ್ (aidu cheela cement) | Cement 5 bags |
| 126 | ಮುಕ್ಕಾಲು ಇಂಚು ಎಲ್ಬೋ ನಾಲ್ಕು (mukkaalu inchu elbow naalku) | ¾" elbow ×4 |
| 127 | ಒಂದು ಇಂಚು ಟೀ ಮೂರು (ondu inchu tee mooru) | 1" tee ×3 |
| 128 | ಎರಡು ಒಂಬತ್ತು ವ್ಯಾಟ್ ಎಲ್‌ಇಡಿ ಬಲ್ಬ್ (eradu ombattu watt LED bulb) | 9 W LED bulb ×2 |
| 129 | ಒಂದು ಸ್ವಿಚ್ ಬೋರ್ಡ್ ಮೂರು ಸ್ವಿಚ್ (ondu switch board mooru switch) | Switch board ×1, Switch ×3 |
| 130 | ಒಂದು ಕೆಜಿ ಮೊಳೆ ಮೂರು ಇಂಚು (ondu kg mole mooru inchu) | 3" nails 1 kg |
| 131 | ಒಂದು ಸುತ್ತಿಗೆ ಒಂದು ಸ್ಕ್ರೂ ಡ್ರೈವರ್ (ondu suttige ondu screw driver) | Hammer, Screwdriver |
| 132 | ಒಂದು ಫೆವಿಕಾಲ್ ಐನೂರು ಗ್ರಾಂ (ondu Fevicol ainooru gram) | Fevicol 500 g |
| 133 | ಹದಿನೈದು ಮೀಟರ್ ಹೋಸ್ ಪೈಪ್ ಅರ್ಧ ಇಂಚು (hadinaidu meter hose pipe ardha inchu) | ½" hose 15 m |
| 134 | ಎರಡು ಟೇಪ್ ಒಂದು ಸೀಲ್ ಟೇಪ್ (eradu tape ondu seal tape) | Tape ×2, Seal tape |
| 135 | ಒಂದು ಕಾಯಿಲ್ ವೈರ್ ಎರಡೂವರೆ ಎಂಎಂ (ondu coil wire eradoovare mm) | 2.5 mm wire 1 coil |
| 136 | ಒಂದು ಇಂಚು ಪೈಪ್ ಆರು ಮೀಟರ್ ಮೂರು (ondu inchu pipe aaru meter mooru) | 1" pipe (6 m) ×3 |
| 137 | ಒಂದು ಟ್ಯಾಪ್ ಅರ್ಧ ಇಂಚು (ondu tap ardha inchu) | ½" tap ×1 |
| 138 | ಹತ್ತು ಆಂಪ್ ಸಾಕೆಟ್ ಎರಡು (hattu amp socket eradu) | 10 A socket ×2 |
| 139 | ಒಂದು ಲೀಟರ್ ಪ್ರೈಮರ್ (ondu litre primer) | Primer 1 L |
| 140 | ಪೈಪ್ ಬೇಡ ತೆಗಿ (pipe beda tegi) | Remove pipe |

## I. Payment and finishing
| # | Say | Opeska should |
|---|---|---|
| 141 | ಬಿಲ್ ಮುಗಿಸಿ (bill mugisi) | Go to payment |
| 142 | ಟೋಟಲ್ ಎಷ್ಟಾಯ್ತು (total eshtaaytu) | Go to payment |
| 143 | ಕ್ಯಾಶ್ (cash) | Paid by cash |
| 144 | ಯುಪಿಐ (UPI) | Paid by UPI |
| 145 | ರಮೇಶ್ ಖಾತೆಗೆ ಹಾಕಿ (Ramesh khaatege haaki) | To Ramesh's khata |
| 146 | ಸಾವಿರ ಕ್ಯಾಶ್ ಬಾಕಿ ರಮೇಶ್ ಖಾತೆಗೆ (saavira cash baaki Ramesh khaatege) | ₹1000 cash, rest to khata |
| 147 | ಐನೂರು ಯುಪಿಐ ಉಳಿದಿದ್ದು ಕ್ಯಾಶ್ (ainooru UPI ulididdu cash) | ₹500 UPI, rest cash |
| 148 | ಹೊಸ ಬಿಲ್ ಶುರು ಮಾಡಿ (hosa bill shuru maadi) | Start a new bill |
| 149 | ಬಿಲ್ ಕ್ಯಾನ್ಸಲ್ (bill cancel) | Clear the bill |
| 150 | ಒಟ್ಟು ಎಷ್ಟು ಆಯ್ತು ಹೇಳಿ (ottu eshtu aaytu heli) | Go to payment |

## J. Noisy takes
Record these lines **again** with noise in the background (TV, music, people talking, a fan
or traffic) and name them with `-noisy`, for example `001-noisy.m4a`:

001, 005, 012, 015, 031, 033, 051, 060, 071, 083, 095, 107, 121, 125, 141, 146

---

**When you're done:** tell me "recordings done" (or which sections). I'll check every file,
build the training set from them, train Opeska's speech model on your GPU, and show you the
before/after accuracy on these same lines.
