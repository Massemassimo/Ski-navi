import fetch,math,os
from concurrent.futures import ThreadPoolExecutor as T
B=fetch.B;z=14;n=2**z
X=lambda lon:int((lon+180)/360*n)
Y=lambda lat:int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
os.makedirs(fetch.raw+'/dem14',exist_ok=True)
J=[(x,y) for x in range(X(B[1]),X(B[3])+1) for y in range(Y(B[2]),Y(B[0])+1)]
def g(a):
    x,y=a;open(f'{fetch.raw}/dem14/{x}_{y}.png','wb').write(fetch.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'))
list(T(8).map(g,J));print(len(J))
