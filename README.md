# Setup
1. supabase.com la free project create pannu -> SQL Editor la schema.sql run pannu
2. Authentication > Users > "Add user" la un email/password create pannu
   (Authentication > Providers > Email la "Allow new signups" OFF pannidu, so yaarum register panna mudiyaadhu)
3. Project Settings > API la URL + anon key edu
4. Local: cp .env.example .env.local, values podu, `npm install && npm run dev`
5. GitHub la push pannu -> vercel.com la Import -> Environment Variables la rendu keys um add pannu -> Deploy
