/* КодоГрад — лёгкая подсветка синтаксиса без зависимостей.
   Портировано из версии на React (src/lib/highlight.ts). */
(function (global) {
  'use strict'

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }

  /* --- Kotlin --- */
  var KOTLIN_KEYWORDS = {
    as:1,break:1,by:1,catch:1,class:1,companion:1,const:1,constructor:1,continue:1,
    data:1,do:1,else:1,enum:1,'false':1,'finally':1,'for':1,'fun':1,'if':1,'in':1,init:1,
    interface:1,internal:1,is:1,lateinit:1,'null':1,object:1,open:1,out:1,override:1,
    'package':1,'private':1,'protected':1,'public':1,'return':1,'super':1,suspend:1,'this':1,
    'throw':1,'true':1,'try':1,typealias:1,'val':1,'var':1,vararg:1,'when':1,where:1,'while':1,
    it:1,Unit:1,String:1,Int:1,Long:1,Double:1,Float:1,Boolean:1,Char:1,List:1
  }
  var KOTLIN_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(@[A-Za-z]\w*)|\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?[fFL]?)\b|\b([A-Za-z_]\w*)\b/g

  /* --- C# --- */
  var CSHARP_KEYWORDS = {
    abstract:1,as:1,base:1,bool:1,break:1,byte:1,case:1,catch:1,char:1,class:1,
    'const':1,continue:1,decimal:1,'default':1,do:1,double:1,else:1,enum:1,event:1,
    'false':1,'finally':1,fixed:1,float:1,foreach:1,'for':1,get:1,'if':1,'in':1,init:1,int:1,
    interface:1,internal:1,is:1,lock:1,long:1,namespace:1,'new':1,'null':1,object:1,
    operator:1,out:1,override:1,params:1,'private':1,'protected':1,'public':1,readonly:1,
    ref:1,'return':1,sbyte:1,sealed:1,set:1,short:1,sizeof:1,static:1,string:1,
    struct:1,switch:1,'this':1,'throw':1,'true':1,'try':1,typeof:1,uint:1,ulong:1,unsafe:1,
    ushort:1,using:1,'var':1,virtual:1,'void':1,volatile:1,'while':1,
    MonoBehaviour:1,GameObject:1,Transform:1,Vector3:1,Rigidbody:1,Collider:1,
    Debug:1,Time:1,Input:1,Destroy:1,Instantiate:1,Quaternion:1,Mathf:1
  }
  var C_LIKE_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?[fFdDmM]?)\b|\b([A-Za-z_]\w*)\b/g

  /* --- C++ --- */
  var CPP_KEYWORDS = {
    alignas:1,auto:1,bool:1,break:1,case:1,catch:1,char:1,class:1,'const':1,
    constexpr:1,continue:1,'default':1,'delete':1,do:1,double:1,else:1,enum:1,explicit:1,
    extern:1,'false':1,float:1,'for':1,forward:1,friend:1,'if':1,inline:1,int:1,long:1,
    mutable:1,namespace:1,'new':1,nullptr:1,operator:1,override:1,'private':1,'protected':1,
    'public':1,'return':1,short:1,signed:1,sizeof:1,static:1,struct:1,switch:1,template:1,
    'this':1,'throw':1,'true':1,'try':1,typedef:1,typename:1,union:1,unsigned:1,using:1,
    virtual:1,'void':1,volatile:1,'while':1,
    UPROPERTY:1,UFUNCTION:1,UCLASS:1,USTRUCT:1,GENERATED_BODY:1,include:1,AActor:1,
    FString:1,FVector:1,UE_LOG:1,PrintString:1,GetWorld:1,Super:1
  }
  var CPP_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(#[A-Za-z_]+[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?[fFlLuU]?)\b|\b([A-Za-z_]\w*)\b/g

  /* --- JavaScript --- */
  var JS_KEYWORDS = {
    async:1,await:1,break:1,case:1,catch:1,class:1,'const':1,continue:1,debugger:1,
    'default':1,'delete':1,do:1,else:1,export:1,extends:1,'false':1,'finally':1,'for':1,
    'function':1,'if':1,import:1,'in':1,instanceof:1,let:1,'new':1,'null':1,of:1,'return':1,
    'super':1,switch:1,'this':1,'throw':1,'true':1,'try':1,typeof:1,undefined:1,'var':1,'void':1,
    'while':1,yield:1,
    console:1,document:1,window:1,Math:1,JSON:1,alert:1,setInterval:1,clearInterval:1,
    setTimeout:1,querySelector:1,textContent:1,onclick:1,addEventListener:1,style:1
  }
  var JS_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?)\b|\b([A-Za-z_$][\w$]*)\b/g

  /* --- Bash --- */
  var BASH_RE = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'[^']*')|\b(git|cd|mkdir|echo|ls|cp|mv|rm|open|code|gradle|adb|curl|export|source)\b/g

  /* --- Markdown --- */
  var MD_RE = /(^#{1,6}[^\n]*)|(\*\*[^*\n]+\*\*)|(`[^`\n]+`)/gm

  /* --- XML / HTML --- */
  var XML_RE = /(<!--[\s\S]*?-->)|(<\/?[\w:.-]+)|("(?:[^"\\]|\\.)*")|([\w:.-]+)(?=\s*=)/g

  /* --- CSS --- */
  var CSS_RE = /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(#[0-9a-fA-F]{3,8}\b)|(@[\w-]+)|\b(\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|deg|fr)?)\b|([\w-]+)(?=\s*:)/g

  function wordClass(word, keywords, code, offset) {
    if (keywords[word]) return 'tok-kw'
    if (/^[A-Z]/.test(word)) return 'tok-type'
    if (code[offset + word.length] === '(') return 'tok-fn'
    return null
  }

  function span(cls, text) {
    return '<span class="' + cls + '">' + esc(text) + '</span>'
  }

  /* Фабрика подсветки: обходит совпадения регулярки и оборачивает их в span-классы */
  function makeHighlighter(re, handle) {
    return function (code) {
      var out = ''
      var last = 0
      var m
      re.lastIndex = 0
      while ((m = re.exec(code)) !== null) {
        out += esc(code.slice(last, m.index))
        out += handle(m, code)
        last = m.index + m[0].length
        if (m[0].length === 0) re.lastIndex++
      }
      out += esc(code.slice(last))
      return out
    }
  }

  var hlKotlin = makeHighlighter(KOTLIN_RE, function (m, code) {
    if (m[1] !== undefined) return span('tok-com', m[0])
    if (m[2] !== undefined) return span('tok-str', m[0])
    if (m[3] !== undefined) return span('tok-ann', m[0])
    if (m[4] !== undefined) return span('tok-num', m[0])
    var cls = wordClass(m[5], KOTLIN_KEYWORDS, code, m.index)
    return cls ? span(cls, m[0]) : esc(m[0])
  })

  var hlCSharp = makeHighlighter(C_LIKE_RE, function (m, code) {
    if (m[1] !== undefined) return span('tok-com', m[0])
    if (m[2] !== undefined) return span('tok-str', m[0])
    if (m[3] !== undefined) return span('tok-num', m[0])
    var cls = wordClass(m[4], CSHARP_KEYWORDS, code, m.index)
    return cls ? span(cls, m[0]) : esc(m[0])
  })

  var hlCpp = makeHighlighter(CPP_RE, function (m, code) {
    if (m[1] !== undefined) return span('tok-com', m[0])
    if (m[2] !== undefined) return span('tok-ann', m[0])
    if (m[3] !== undefined) return span('tok-str', m[0])
    if (m[4] !== undefined) return span('tok-num', m[0])
    var cls = wordClass(m[5], CPP_KEYWORDS, code, m.index)
    return cls ? span(cls, m[0]) : esc(m[0])
  })

  var hlJs = makeHighlighter(JS_RE, function (m, code) {
    if (m[1] !== undefined) return span('tok-com', m[0])
    if (m[2] !== undefined) return span('tok-str', m[0])
    if (m[3] !== undefined) return span('tok-num', m[0])
    var cls = wordClass(m[4], JS_KEYWORDS, code, m.index)
    return cls ? span(cls, m[0]) : esc(m[0])
  })

  var hlBash = makeHighlighter(BASH_RE, function (m) {
    if (m[1] !== undefined) return span('tok-com', m[0])
    if (m[2] !== undefined) return span('tok-str', m[0])
    if (m[3] !== undefined) return span('tok-fn', m[0])
    return esc(m[0])
  })

  var hlMd = makeHighlighter(MD_RE, function (m) {
    if (m[1] !== undefined) return span('tok-kw', m[0])
    if (m[2] !== undefined) return span('tok-type', m[0])
    if (m[3] !== undefined) return span('tok-str', m[0])
    return esc(m[0])
  })

  var hlXml = makeHighlighter(XML_RE, function (m) {
    if (m[1] !== undefined) return span('tok-com', m[0])
    if (m[2] !== undefined) return span('tok-kw', m[0])
    if (m[3] !== undefined) return span('tok-str', m[0])
    if (m[4] !== undefined) return span('tok-fn', m[0])
    return esc(m[0])
  })

  var hlCss = makeHighlighter(CSS_RE, function (m) {
    if (m[1] !== undefined) return span('tok-com', m[0])
    if (m[2] !== undefined) return span('tok-str', m[0])
    if (m[3] !== undefined) return span('tok-num', m[0])
    if (m[4] !== undefined) return span('tok-ann', m[0])
    if (m[5] !== undefined) return span('tok-num', m[0])
    if (m[6] !== undefined) return span('tok-fn', m[0])
    return esc(m[0])
  })

  function highlightCode(code, language) {
    switch (language) {
      case 'kotlin': return hlKotlin(code)
      case 'bash': return hlBash(code)
      case 'md': return hlMd(code)
      case 'xml':
      case 'html': return hlXml(code)
      case 'css': return hlCss(code)
      case 'js': return hlJs(code)
      case 'csharp': return hlCSharp(code)
      case 'cpp': return hlCpp(code)
      default: return esc(code)
    }
  }

  var LANG_LABELS = {
    kotlin: 'Kotlin',
    bash: 'Терминал',
    md: 'Markdown',
    xml: 'XML',
    text: 'Шаги',
    csharp: 'C#',
    cpp: 'C++',
    html: 'HTML',
    css: 'CSS',
    js: 'JavaScript'
  }

  global.KG = global.KG || {}
  global.KG.highlight = highlightCode
  global.KG.langLabel = function (lang) { return LANG_LABELS[lang] || lang }
})(window)
