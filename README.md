# 📺 YouTube Clone - Full-Stack Video Sharing & Streaming Platform

A professional, full-stack video streaming and sharing platform inspired by YouTube, built from scratch using modern web technologies with pure JavaScript.

---

## 🚀 Tech Stack

| Domain | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | [Next.js](https://nextjs.org/) + [React](https://react.dev/) | SSR/SSG-ready user interface, fast client routing, component modularity |
| **Styling** | [Tailwind CSS](https://tailwindcss.com/) + CSS3 | Modern, utility-first responsive styling for all screen sizes |
| **Backend** | [Node.js](https://nodejs.org/) + [Express.js](https://expressjs.com/) | RESTful API server, routing, controllers, and middleware pipeline |
| **Database** | [MongoDB Atlas](https://www.mongodb.com/atlas) + [Mongoose](https://mongoosejs.com/) | Cloud NoSQL database with schema validation, indexing, and aggregation pipelines |
| **Authentication** | [JWT (JSON Web Tokens)](https://jwt.io/) + [Bcrypt.js](https://github.com/dcodeIO/bcrypt.js) | Stateless, secure user authentication with access and refresh tokens |
| **Media Storage** | [Cloudinary](https://cloudinary.com/) + [Multer](https://github.com/expressjs/multer) | Cloud-based video and image (thumbnails, avatars, banners) upload, transformation, and CDN streaming |

---

## 📁 Project Architecture & Directory Structure

The project maintains a strict separation of concerns between client and server:

```text
YouTube-Clone/
├── client/                           # Next.js Frontend (JavaScript)
│   ├── public/                       # Static public assets (icons, placeholders, SVGs)
│   ├── src/
│   │   ├── components/               # Modular, reusable React components
│   │   │   ├── common/               # Atoms: Buttons, Inputs, Dropdowns, Loaders, Modals
│   │   │   ├── layout/               # Shell: Navbar, Sidebar, CategoryBar, BaseLayout
│   │   │   ├── video/                # Video: VideoCard, VideoPlayer, VideoGrid, CommentSection
│   │   │   ├── channel/              # Channel: ChannelHeader, ChannelTabs, ChannelVideos
│   │   │   └── auth/                 # Auth: LoginModal, RegisterModal, ProtectedRoute
│   │   ├── context/                  # React Contexts for global state (AuthContext, UIContext)
│   │   ├── hooks/                    # Custom React hooks (useAuth, useVideo, useDebounce)
│   │   ├── pages/                    # Next.js Page-based Routing
│   │   │   ├── _app.js               # Application wrapper with global providers
│   │   │   ├── _document.js          # HTML document blueprint
│   │   │   ├── index.js              # Home feed with video recommendations
│   │   │   ├── watch/
│   │   │   │   └── [id].js           # Video watch page with player, details, and comments
│   │   │   ├── channel/
│   │   │   │   └── [id].js           # Channel page displaying uploads and statistics
│   │   │   ├── search.js             # Search results page
│   │   │   ├── upload.js             # Studio upload page (video file & thumbnail)
│   │   │   ├── history.js            # User watch history
│   │   │   ├── subscriptions.js      # Videos from subscribed channels
│   │   │   ├── playlists.js          # User-curated playlists
│   │   │   ├── login.js              # Authentication login page
│   │   │   └── register.js           # Authentication register page
│   │   ├── services/                 # API service layer (Axios client with interceptors)
│   │   ├── styles/                   # Global styles and Tailwind directives
│   │   └── utils/                    # Client-side helper functions (formatViews, timeAgo, formatDuration)
│   ├── next.config.js                # Next.js configuration (e.g., remote image domains)
│   ├── tailwind.config.js            # Tailwind CSS configuration
│   ├── postcss.config.js             # PostCSS plugins config
│   ├── package.json                  # Client dependencies & scripts
│   └── .env.local.example            # Sample frontend environment variables
│
├── server/                           # Express.js Backend (JavaScript)
│   ├── src/
│   │   ├── config/                   # Configuration files (DB connection, Cloudinary, CORS)
│   │   ├── controllers/              # Request handlers containing business logic
│   │   │   ├── auth.controller.js    # Register, login, logout, refresh tokens
│   │   │   ├── user.controller.js    # Profile management, channel details, avatar/cover updates
│   │   │   ├── video.controller.js   # Video upload, retrieval, search, views, delete
│   │   │   ├── comment.controller.js # Comment creation, edit, deletion, replies
│   │   │   ├── like.controller.js    # Video and comment like/dislike toggle
│   │   │   ├── subscription.controller.js # Subscribe/unsubscribe and subscriber lists
│   │   │   └── playlist.controller.js # Playlist CRUD operations
│   │   ├── middleware/               # Express middlewares
│   │   │   ├── auth.middleware.js    # JWT token verification & user attachment
│   │   │   ├── multer.middleware.js  # Multipart/form-data handler for temporary local uploads
│   │   │   ├── error.middleware.js   # Centralized error handler
│   │   │   └── validate.middleware.js# Request validation checks
│   │   ├── models/                   # Mongoose data models
│   │   │   ├── User.js               # User accounts, credentials, and profile links
│   │   │   ├── Video.js              # Video metadata, URLs, views, and duration
│   │   │   ├── Comment.js            # Comments and threaded replies
│   │   │   ├── Like.js               # Polymorphic likes (videos and comments)
│   │   │   ├── Subscription.js       # Channel follower relationships
│   │   │   ├── Playlist.js           # Custom user playlists
│   │   │   └── History.js            # Watch history tracking
│   │   ├── routes/                   # REST API route declarations
│   │   │   ├── auth.routes.js
│   │   │   ├── user.routes.js
│   │   │   ├── video.routes.js
│   │   │   ├── comment.routes.js
│   │   │   ├── like.routes.js
│   │   │   ├── subscription.routes.js
│   │   │   ├── playlist.routes.js
│   │   │   └── index.js              # Unified API router mounting /api/v1/*
│   │   ├── utils/                    # Server utilities (ApiResponse, ApiError, Cloudinary helper)
│   │   └── server.js                 # Entry point: Express app creation and listener
│   ├── package.json                  # Backend dependencies & scripts
│   └── .env.example                  # Sample backend environment variables
│
├── .gitignore                        # Global Git ignore rules (node_modules, .env, uploads)
└── README.md                         # Project documentation
```

---

## 🗄️ Database Schema Design (MongoDB)

Our MongoDB schema design leverages references with targeted indexing for optimal read and write performance:

```
+------------------+         +-------------------+         +-------------------+
|      User        |         |       Video       |         |   Subscription    |
+------------------+         +-------------------+         +-------------------+
| _id              |<---+    | _id               |<---+    | _id               |
| username         |    +----| owner (User Ref)  |    |    | subscriber (User) |
| email            |         | title             |    |    | channel (User)    |
| password (hash)  |         | description       |    |    | createdAt         |
| avatar           |         | videoUrl          |    |    +-------------------+
| coverImage       |         | thumbnailUrl      |    |
| refreshToken     |         | duration          |    |    +-------------------+
| createdAt        |         | views             |    |    |       Like        |
+------------------+         | isPublished       |    |    +-------------------+
                             | category          |    |    | _id               |
                             | tags              |    +----| video (Video Ref) |
                             | createdAt         |    |    | comment (Ref, opt)|
                             +-------------------+    |    | likedBy (User Ref)|
                                       ^              |    | type (like/dislike|
                                       |              |    +-------------------+
                             +-------------------+    |
                             |      Comment      |    |    +-------------------+
                             +-------------------+    |    |     Playlist      |
                             | _id               |    |    +-------------------+
                             | video (Video Ref) |----+    | _id               |
                             | owner (User Ref)  |         | name              |
                             | content           |         | description       |
                             | parentComment     |         | owner (User Ref)  |
                             | createdAt         |         | videos [Video Ref]|
                             +-------------------+         +-------------------+
```

### Key Performance Indexes:
- **Search Optimization**: Text index on `Video.title` and `Video.description`.
- **Relationship Constraints**: Compound unique index on `Subscription { subscriber: 1, channel: 1 }` and `Like { likedBy: 1, video: 1 }`.
- **Feed Queries**: Descending index on `Video.createdAt` and `Video.views`.

---

## 🗺️ 10-Phase Implementation Roadmap

1. **Phase 1: Project Initialization & Environment Setup**
   - Initialize root repository, `.gitignore`, and separate `client` and `server` folders.
   - Configure npm packages, linting, and scripts.
   - Set up template environment variables (`.env.example`).

2. **Phase 2: Database Connection & Core Schema Design**
   - Establish reliable MongoDB Atlas connection with Mongoose.
   - Define data schemas with strict validation, defaults, and compound indexes.
   - Set up standard response and error wrappers (`ApiResponse`, `ApiError`, `asyncHandler`).

3. **Phase 3: Backend Authentication & Authorization (JWT)**
   - Implement user registration with password hashing (`bcryptjs`).
   - Implement user login issuing access and refresh tokens.
   - Implement token refresh mechanism and protected route verification middleware.

4. **Phase 4: Cloudinary Media Upload Infrastructure**
   - Configure Multer for disk-buffered temporary uploads.
   - Integrate Cloudinary SDK for video and image uploading with auto-cleanup of local temp files.
   - Handle video metadata capture (duration, resolution, public IDs).

5. **Phase 5: Core Video Management API**
   - Endpoints to upload video, update details, delete video, and toggle publication status.
   - Paginated public video feeds (trending, latest, category filtering).
   - Video watch endpoint with view counter increment logic.

6. **Phase 6: Social Interactions API (Likes, Comments, Subscriptions & Playlists)**
   - Toggle like/dislike on videos and comments.
   - Nested comment threads (top-level comments and replies).
   - Channel subscription toggling and subscriber stats.
   - Playlist creation, adding/removing videos, and watch history tracking.

7. **Phase 7: Frontend Setup, Layout & Theming**
   - Initialize Next.js project with Tailwind CSS configuration.
   - Build core layout: responsive Navbar (search bar, user profile menu) and collapsible Sidebar.
   - Create category filter chips and theme/layout containers.

8. **Phase 8: Frontend Auth & State Management**
   - Configure global `AuthContext` for managing current user state.
   - Build custom Axios instance with interceptors for token handling.
   - Create sign-in and sign-up pages with real-time field validation.

9. **Phase 9: Video Playback, Studio Upload & Channel Pages**
   - Build custom video player component with play/pause, seekbar, volume, duration, and fullscreen.
   - Develop video watch page with interactive like buttons, subscriber actions, and comment system.
   - Build Studio upload page with drag-and-drop, thumbnail preview, and upload progress feedback.
   - Build Channel Profile page featuring user videos and subscriber counts.

10. **Phase 10: Search, Filtering, Polish, Testing & Deployment**
    - Implement live search with debounced queries and category filters.
    - Build Watch History and Playlists management views.
    - End-to-end testing, error boundary protection, responsive optimizations.
    - Provide production deployment guide (e.g., Vercel for frontend, Render/Railway for backend, MongoDB Atlas, Cloudinary).

---

## 🛡️ Best Practices & Architecture Highlights
- **JavaScript Throughout**: Pure modern JavaScript (ES6+) for beginner friendliness without TypeScript compilation hurdles.
- **MVC Backend**: Clear separation between HTTP routing (`routes/`), request processing (`controllers/`), database queries (`models/`), and cross-cutting concerns (`middleware/`).
- **Fail-Safe Uploads**: Multer temporarily holds files in local disk storage before streaming to Cloudinary, ensuring failed uploads never leave orphaned files.
- **Secure Token Strategy**: Access tokens are short-lived; refresh tokens provide continuous sessions while supporting instant revocation.

