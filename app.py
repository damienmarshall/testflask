from flask import Flask, render_template, request, jsonify
from deep_translator import GoogleTranslator

app = Flask(__name__)

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/translate', methods=['POST'])
def translate():
    data = request.get_json()
    text = data.get('text', '').strip()
    
    if not text:
        return jsonify({'translation': ''})

    try:
        # Translate to Irish (ga)
        translation = GoogleTranslator(source='auto', target='ga').translate(text)
        return jsonify({'translation': translation})
    except Exception as e:
        return jsonify({'translation': f"Error: {str(e)}"}), 500

if __name__ == '__main__':
    app.run(debug=True)
