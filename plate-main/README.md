# 🚗 PlateScan - License Plate Detection App

A complete license plate detection and OCR system with a FastAPI backend and React Native mobile app.

![Python](https://img.shields.io/badge/Python-3.11-blue)
![React Native](https://img.shields.io/badge/React%20Native-0.76-61dafb)
![YOLOv8](https://img.shields.io/badge/YOLOv8-Object%20Detection-green)

## 📋 Features

- 📷 Capture or select images from gallery
- 🔍 Automatic license plate detection using YOLOv8
- 📝 OCR text extraction using EasyOCR
- 📚 Scan history with search functionality
- 🗑️ Delete individual or all scan records

---

## 🏗️ Project Structure

```
dataset/
├── backend/               # FastAPI Python backend
│   ├── main.py           # Main API server
│   ├── requirements.txt  # Python dependencies
│   └── scans.json        # Scan history storage
├── PlateScanApp/         # React Native mobile app
│   ├── src/
│   │   ├── components/   # UI components
│   │   ├── screens/      # App screens
│   │   ├── services/     # API services
│   │   └── types/        # TypeScript types
│   └── android/          # Android build files
└── best.onnx             # YOLO model (download separately)
```

---

## 🚀 Setup Instructions

### Prerequisites

- **Python 3.11** (Not 3.12 or higher due to compatibility)
- **Node.js 18+** and npm
- **Android Studio** (for React Native)
- **Java JDK 17+**

---

### 1️⃣ Backend Setup

#### Step 1: Navigate to backend folder
```bash
cd backend
```

#### Step 2: Create Python 3.11 virtual environment

**Windows:**
```powershell
# Find your Python 3.11 installation path first
py -3.11 -m venv venv311
.\venv311\Scripts\activate
```

**macOS/Linux:**
```bash
python3.11 -m venv venv311
source venv311/bin/activate
```

#### Step 3: Install dependencies
```bash
pip install -r requirements.txt
```

#### Step 4: Download the YOLO model

You need to download or train a YOLO model for license plate detection.

**Option A: Train your own model (Recommended)**
1. Go to [Google Colab](https://colab.research.google.com)
2. Use the training notebook (see Training section below)
3. Export as ONNX format
4. Save as `best.onnx` in the project root folder

**Option B: Use a pre-trained model**
- Download a license plate detection model from [Ultralytics Hub](https://hub.ultralytics.com/) or [Roboflow](https://roboflow.com/)
- Convert to ONNX format if needed
- Save as `best.onnx` in the project root folder

#### Step 5: Run the backend
```bash
python main.py
```

The server will start at `http://localhost:8000`

**API Endpoints:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | Health check |
| POST | `/detect` | Detect plates in image |
| POST | `/scans/save` | Save scan result |
| GET | `/scans` | Get all scans |
| DELETE | `/scans/{id}` | Delete a scan |

---

### 2️⃣ Frontend Setup (React Native)

#### Step 1: Navigate to app folder
```bash
cd PlateScanApp
```

#### Step 2: Install dependencies
```bash
npm install
```

#### Step 3: Set up Android environment

**Windows - Set Environment Variables:**

1. Open System Properties → Environment Variables
2. Add these **System variables**:

| Variable | Value |
|----------|-------|
| `JAVA_HOME` | `C:\Program Files\Android\Android Studio\jbr` |
| `ANDROID_HOME` | `C:\Users\<YourUsername>\AppData\Local\Android\Sdk` |

3. Add to **Path**:
   - `%ANDROID_HOME%\platform-tools`
   - `%ANDROID_HOME%\emulator`

**macOS/Linux - Add to ~/.bashrc or ~/.zshrc:**
```bash
export JAVA_HOME=/Applications/Android\ Studio.app/Contents/jbr/Contents/Home
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator
```

#### Step 4: Connect device or start emulator

**Physical Device:**
1. Enable Developer Options on your Android phone
2. Enable USB Debugging
3. Connect via USB
4. Verify: `adb devices`

**Emulator:**
1. Open Android Studio → Device Manager
2. Create/Start an emulator

#### Step 5: Run the app
```bash
npm run android
```

---

## 🎓 Training Your Own Model (Google Colab)

### Step 1: Open Google Colab
Go to [colab.research.google.com](https://colab.research.google.com)

### Step 2: Run these cells

```python
# Cell 1: Install dependencies
!pip install ultralytics roboflow

# Cell 2: Download US License Plate dataset from Roboflow
from roboflow import Roboflow
rf = Roboflow(api_key="YOUR_API_KEY")  # Get free key at roboflow.com
project = rf.workspace().project("license-plate-recognition-rxg4e")
dataset = project.version(4).download("yolov8")

# Cell 3: Train the model
from ultralytics import YOLO
model = YOLO('yolov8n.pt')
model.train(
    data=f"{dataset.location}/data.yaml",
    epochs=50,
    imgsz=640,
    batch=16,
    name='us_plates'
)

# Cell 4: Export to ONNX
best_model = YOLO('runs/detect/us_plates/weights/best.pt')
best_model.export(format='onnx')

# Cell 5: Download the model
from google.colab import files
files.download('runs/detect/us_plates/weights/best.onnx')
```

### Step 3: Save the model
Place the downloaded `best.onnx` in your project root folder.

---

## 🔧 Troubleshooting

### Backend Issues

**NumPy/OpenCV import error:**
```
ImportError: Error importing numpy
```
**Solution:** Make sure you're using Python 3.11, not 3.12+

**Model not found:**
```
FileNotFoundError: best.onnx does not exist
```
**Solution:** Download/train a model and save as `best.onnx` in project root

### Frontend Issues

**JAVA_HOME not set:**
```
JAVA_HOME is not set
```
**Solution:** Set JAVA_HOME as a System environment variable (see setup above)

**ADB not found:**
```
adb is not recognized
```
**Solution:** Add `%ANDROID_HOME%\platform-tools` to your PATH

**No device connected:**
```
No connected devices
```
**Solution:** Connect a physical device with USB debugging enabled, or start an emulator

---

## 📱 App Screenshots

| Scan Screen | History Screen |
|-------------|----------------|
| Capture/select image and detect plates | View and manage scan history |

---

## 🛠️ Tech Stack

| Component | Technology |
|-----------|------------|
| Backend | FastAPI, Python 3.11 |
| ML Model | YOLOv8 (ONNX) |
| OCR | EasyOCR |
| Frontend | React Native 0.76 |
| Navigation | React Navigation |
| HTTP Client | Axios |

---

## 📄 License

MIT License - Feel free to use and modify!

---

## 👤 Author

**rohith4750**

---

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch
3. Commit your changes
4. Push and open a Pull Request

