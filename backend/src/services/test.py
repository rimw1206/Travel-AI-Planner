from langchain_community.document_loaders import DirectoryLoader, UnstructuredPDFLoader

loader = DirectoryLoader(
    path="./upload",
    glob="**/*.pdf",
    loader_cls=UnstructuredPDFLoader,
    progress_bar=True
)
docs = loader.load()

from langchain.text_splitter import RecursiveCharacterTextSplitter
split_texts = RecursiveCharacterTextSplitter(
    chunk_size=1000,
    chunk_overlap=200,
    strip_whitespace=True,
    separators=["\n\n", "\n", " ", ""]
)

split = split_texts.split_documents(docs)

from langchain.embeddings import OpenAIEmbeddings
embeddings = OPenAIEmbeddings(
    model="text-embedding-3-large",
)

from langchain.vectorstores import FAISS
vector_store = FAISS.from_documents(
    documents=split,
    embedding=embeddings,
    distance_stategy=FAISS.DistanceStrategy.COSINE
)

retriever = vector_Store.as_retriever(
    search_type="similarity_score_threshold",
    search_kwargs={"k": 3, "threshold": 0.2}
)

template = "you are a helpful assistant. Use the following pieces of context to answer the question at the end. If you don't know the answer, just say that you don't know, don't try to make up an answer. Context: {context} Question: {question}"

from langchain_core.prompts import ChataPromptTemplate

prompt = ChatPromptTemplate.from_template(template)

llm = ChatOpenAI(
    model_name="gpt-4o-mini",
    temperature=0,
)

rag_chain = (
    { "context": retriever, "question": RunnablePassThrough() }
    | prompt
    | llm
    | StrOutputParser()
)

question = input("Enter your question: ")
answer = rag_chain.invoke(question)

print(answer)
