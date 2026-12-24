project: 2 index.html, 3 style.css, 4 script.js
---
Here's a simple to-do app split into three files.

## Project structure

```
todo/
├── index.html
├── style.css
└── script.js
```

### index.html

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>To-Do List</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="container">
    <h1>To-Do List</h1>
    <input type="text" id="taskInput" placeholder="Add a task...">
    <button id="addBtn">Add</button>
    <ul id="taskList"></ul>
  </div>
  <script src="script.js"></script>
</body>
</html>
```

### style.css

```css
body {
  font-family: Arial, sans-serif;
  background: #f4f4f9;
}

.container {
  max-width: 400px;
  margin: 40px auto;
}

#taskList li {
  color: rgb(0, 100, 0);
}
```

### script.js

```javascript
const taskInput = document.getElementById('taskInput');
const addBtn = document.getElementById('addBtn');
const taskList = document.getElementById('taskList');

function addTask(text) {
  const li = document.createElement('li');
  li.textContent = text;
  taskList.appendChild(li);
}

addBtn.addEventListener('click', () => {
  if (!taskInput.value.trim()) return;
  addTask(taskInput.value.trim());
  taskInput.value = '';
});

addTask('Buy milk');
```

## How to run

Save all three files in the same folder and open `index.html` in your browser.
