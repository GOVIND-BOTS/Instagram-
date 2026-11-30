Govindreels

An independent Instagram-inspired social photo and short-video sharing web app with original Govindreels branding.

Features

- Username and password login with password hashing
- Email or international mobile signup with OTP verification
- Forgot-password recovery with OTP
- Profile photo upload and profile editing
- Photo and video posts
- Reels feed
- Likes and comments
- People search and follow/unfollow
- User profiles and post grids
- Responsive mobile layout
- PostgreSQL database and Cloudinary media storage
- Render deployment blueprint and health endpoint

Local setup

1. Install Node.js 20 or newer and PostgreSQL.
2. Copy .env.example to .env and set DATABASE_URL and JWT_SECRET.
3. Create a Cloudinary account and set its cloud name, API key and API secret in .env.
4. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM for email OTP delivery.
5. Configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_PHONE_NUMBER for SMS OTP delivery. Phone numbers must use international format such as +919876543210.
6. Set OTP_SECRET to a long random value.
7. Run npm install.
8. Run npm start and open http://localhost:3000.

Render deployment

1. Open the Render Blueprint creation page and connect this GitHub repository.
2. Render reads render.yaml and creates the Govindreels web service and PostgreSQL database.
3. Enter Cloudinary, SMTP and Twilio credentials in the Render Environment tab.
4. Deploy and open the generated onrender.com address.

The Blueprint uses Render's free web and PostgreSQL plans for an initial demo. Free web services sleep after inactivity, and free Render PostgreSQL databases expire after 30 days. Upgrade the database before using Govindreels for long-term data.

Keep .env and all service credentials private. This project is independent and is not affiliated with Instagram or Meta.

Project name: Govindreels