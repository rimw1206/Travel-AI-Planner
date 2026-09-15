from langchain_community.document_loaders import DirectoryLoader, UnstructuredFileLoader
loader = DirectoryLoader(
    path="./src",
    glob="**/*.py",
    loader_cls=UnstructuredFileLoader
)

docs = loader.load()

from langchain.text_splitter import RecursiveCharacterTextSplitter
splitter = RecursiveCharacterTextSplitter(
    chunk_size=1000,
    chunk_overlap=200,
    strip_whitespace=True,
    separators=["\n\n", "\n", " ", ""]
)
split_docs = splitter.split_documents(docs)

from langchain.embeddings import OpenAIEmbeddings
embeddings = OpenAIEmbeddings(
    model="text-embedding-3-large",
)

from langchain.vectorstores import FAISS
vector_store = FAISS.from_documents(
    embedding=embeddings,
    documents=split_docs,
    distance_strategy=FAISS.DistanceStrategy.COSINE
)

retriever = vector_store.as_retriever(
    search_type="similarity_score_threshold",
    search_kwargs={"k": 3, "threshold": 0.2}
)

from langchain_core.prompts import ChatPromptTemplate
template = "You are a helpful assistant. Use the following pieces of context to answer the question at the end. If you don't know the answer, just say that you don't know, don't try to make up an answer. Context: {context} Question: {question}"

prompt = ChatPromptTemplate.from_template(template)

from langchain.chat_models import ChatOpenAI
llm = ChatOpenAI(
    model_name="gpt-4o-mini",
    temperature=0,
)

from langchain_core.schema import RunnablePassThrough, StrOutputParser
rag_chain = (
    { "context": retriever, "question": RunnablePassThrough() }
    | prompt
    | llm
    | StrOutputParser()
)

question = input("Enter your question: ")
answer = rag_chain.invoke(question)

print(answer)
