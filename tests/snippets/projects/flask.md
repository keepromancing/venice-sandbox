project: 2 templates/index.html, 3 static/style.css
---
`app.py`
```python
from flask import Flask, render_template

app = Flask(__name__)

@app.route('/')
def home():
    return render_template('index.html')
```

`templates/index.html`
```html
<!DOCTYPE html>
<html>
<head>
  <title>Flask app</title>
  <link rel="stylesheet" href="{{ url_for('static', filename='style.css') }}">
</head>
<body><h1 class="hero">Hello from Flask</h1></body>
</html>
```

`static/style.css`
```css
.hero { color: rgb(60, 0, 60); }
```
