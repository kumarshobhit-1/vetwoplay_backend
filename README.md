# Vetwoplay Backend API Gateway

A robust, production-ready RESTful API gateway built with **Node.js**, **Express**, and **MongoDB (Mongoose)**. It provides media hosting, authentication session controls, full text indexing search suggestions, microblogging routes, and playlist controllers.

---

## 🛠️ Technology Stack

* **Runtime Environment**: Node.js
* **Framework**: Express.js
* **Database**: MongoDB (Mongoose ODM)
* **Media Cloud Services**: Cloudinary (Image and video hosting & transformations)
* **File Upload Processing**: Multer middleware
* **Authentication**: JWT (JSON Web Tokens) with separate Access and Refresh Tokens stored securely in HTTP-only cookies

---

## 📂 Folder Structure

```text
backend/
├── public/                 # Temporary directory for file upload parsing
├── src/
│   ├── db/
│   │   └── index.js        # Mongoose database connection client
│   ├── controllers/        # Route logic handlers
│   │   ├── comment.controllers.js
│   │   ├── contact.controllers.js
│   │   ├── dashboard.controllers.js
│   │   ├── like.controllers.js
│   │   ├── playlist.controllers.js
│   │   ├── subscription.controllers.js
│   │   ├── tweet.controllers.js
│   │   └── user.controllers.js
│   ├── models/             # Mongoose schemas definition
│   │   ├── comment.models.js
│   │   ├── contact.models.js
│   │   ├── like.models.js
│   │   ├── playlist.models.js
│   │   ├── subscription.models.js
│   │   ├── tweet.models.js
│   │   ├── user.models.js
│   │   └── video.models.js
│   ├── routes/             # Router endpoints mappings
│   │   ├── comment.route.js
│   │   ├── contact.routes.js
│   │   ├── dashboard.routes.js
│   │   ├── like.routes.js
│   │   ├── playlist.routes.js
│   │   ├── subscription.routes.js
│   │   ├── tweet.routes.js
│   │   └── user.routes.js
│   ├── middleware/
│   │   ├── auth.middleware.js # JWT verification
│   │   └── multer.middleware.js # File processing settings
│   ├── utils/              # Helper modules (Cloudinary sync, custom API responses, and errors)
│   │   ├── apiError.js
│   │   ├── apiResponse.js
│   │   ├── asyncHandler.js
│   │   └── cloudinary.js
│   ├── app.js              # Express app setup & global middlewares configuration
│   └── index.js            # Server entrance, database initialization, and port listener
├── .env.sample             # Environment configuration template
├── package.json            # Scripts & dependencies configuration
└── README.md               # This document
```

---

## 🔌 API Endpoints Reference

### 1. User Authentication & Profile (`/api/v1/users`)
* `POST /register` - Sign up user (receives fullName, email, username, password, avatar, coverImage)
* `POST /login` - Log in user (generates access/refresh tokens)
* `POST /logout` - Log out current user (clears tokens)
* `POST /refresh-token` - Renew session access token
* `GET /current-user` - Fetch authenticated user details
* `GET /suggestions` - Debounced search autocomplete results (returns creators, videos, playlists matching query)
* `GET /c/:username` - Fetch creator channel profile metadata

### 2. Video Management (`/api/v1/videos`)
* `GET /allvideos` - Paginated query list with search/category/userId filters
* `POST /publish-video` - Upload video file & thumbnail (Cloudinary hosted)
* `GET /watch/:videoId` - Increments view count & retrieves player specs
* `PATCH /update-video/:videoId` - Edit video title, description, and thumbnail
* `DELETE /delete-video/:videoId` - Removes video from DB and deletes assets from Cloudinary

### 3. Tweets & Microblogging (`/api/v1/tweet`)
* `POST /create-tweet` - Post tweet with optional image file attachment
* `GET /alltweets` - Retrieve all community tweets (paginated)
* `GET /getusertweet/:userId` - Retrieve all tweets authored by a specific user
* `PATCH /update-tweet/:tweetId` - Edit tweet content text
* `DELETE /delete-tweet/:tweetId` - Delete tweet post

### 4. Playlists (`/api/v1/playlists`)
* `POST /createplaylist` - Initialize new playlist container
* `POST /add-video/:playlistId/:videoId` - Add video to playlist
* `POST /remove-video/:playlistId/:videoId` - Remove video from playlist
* `GET /showplaylist/:userId` - Retrieve playlists owned by a user
* `GET /getplaylistbyid/:playlistId` - Retrieve details and video entries of a playlist

### 5. Likes (`/api/v1/likes`)
* `POST /videolike/:videoId` - Toggle like on a video
* `POST /tweetlike/:tweetId` - Toggle like on a tweet
* `GET /likedvideos` - List all videos liked by the authenticated user

---

## 🏁 Getting Started

### 1. Prerequisites
Ensure you have **Node.js** (v18+) and a running **MongoDB** instance (local or Atlas cluster).

### 2. Installation
Navigate into the backend directory and install dependencies:
```bash
cd backend
npm install
```

### 3. Configure Environment Variables
Create a `.env` file based on `.env.sample`:
```env
PORT=8000
MONGODB_URI=mongodb://localhost:27017/vetwoplay
ACCESS_TOKEN_SECRET=your_access_token_secret_key
ACCESS_TOKEN_EXPIRY=1d
REFRESH_TOKEN_SECRET=your_refresh_token_secret_key
REFRESH_TOKEN_EXPIRY=10d

CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
```

### 4. Running Local Server
Launch the server in development mode (hot reloading with nodemon):
```bash
npm run dev
```
The server will boot up at [http://localhost:8000](http://localhost:8000).