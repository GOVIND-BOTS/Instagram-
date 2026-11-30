Govindreels

An independent Instagram-inspired social photo and short-video sharing web app with original Govindreels branding.

Features

- Account registration and login with password hashing
- Photo and video posts
- Reels feed
- Likes and comments
- People search and follow/unfollow
- User profiles and post grids
- Responsive mobile layout and installable PWA shell
- PostgreSQL database and Cloudinary media storage
- Render deployment blueprint and health endpoint

Local setup

1. Install Node.js 20 or newer and PostgreSQL.
2. Copy .env.example to .env and set DATABASE_URL and JWT_SECRET.
3. Create a Cloudinary account and set its cloud name, API key and API secret in .env.
4. Run npm install.
5. Run npm start and open http://localhost:3000.

Render deployment

1. Push this repository to GitHub.
2. In Render, choose New, then Blueprint, and connect this repository.
3. Create a PostgreSQL database and set its internal connection string as DATABASE_URL.
4. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET to the web service environment.
5. Deploy. Render checks the /health endpoint.

Keep .env and all service credentials private. This project is independent and is not affiliated with Instagram or Meta.

Project name: Govindreels