// Offline BodyParts3D source review; never bundled or used by acquisition.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

using P = std::array<double,3>;
using I = std::array<int,3>;
struct Obj { std::vector<P> v; std::vector<I> f; };
Obj read_obj(const char* file) {
    std::ifstream in(file);
    if (!in) throw std::runtime_error("Cannot open OBJ");
    Obj mesh;
    std::string line;
    while (std::getline(in,line)) {
        if (line.starts_with("v ")) {
            std::istringstream s(line.substr(2)); P p;
            if (!(s >> p[0] >> p[1] >> p[2]) || !std::all_of(p.begin(),p.end(),[](double x){return std::isfinite(x)&&std::abs(x)<5000;})) throw std::runtime_error("Bad vertex");
            mesh.v.push_back(p);
        }
        if (line.starts_with("f ")) {
            std::istringstream s(line.substr(2)); I f; std::string k;
            for (int& i : f) {
                if (!(s >> k)) throw std::runtime_error("Bad face");
                i=std::stoi(k)-1;
                if (i<0 || size_t(i)>=mesh.v.size()) throw std::runtime_error("Bad index");
            }
            if (s >> k) throw std::runtime_error("Only triangles expected");
            mesh.f.push_back(f);
        }
    }
    if (mesh.v.empty() || mesh.f.empty()) throw std::runtime_error("Empty mesh");
    return mesh;
}
int main(int argc,char** argv) {
    if (argc!=5 && argc!=7) throw std::runtime_error("skin.obj spacing phase output-mask [min-z max-z]");
    const Obj m=read_obj(argv[1]); const double step=std::stod(argv[2]), phase=std::stod(argv[3]);
    if(!std::isfinite(step)||step<1.25||step>4||!std::isfinite(phase)||phase<0||phase>=1) throw std::runtime_error("Invalid grid");
    P lo=m.v[0], hi=lo; I n;
    for(const auto& p:m.v) for(int a=0;a<3;a++){lo[a]=std::min(lo[a],p[a]);hi[a]=std::max(hi[a],p[a]);}
    for(int a=0;a<3;a++){lo[a]=std::floor(lo[a]/step)*step+(phase-2)*step;n[a]=int(std::ceil((hi[a]-lo[a])/step))+3;}
    if (uint64_t(n[0])*n[1]*n[2]>150000000) throw std::runtime_error("Review lattice is too large");
    const I stride{1,n[0],n[0]*n[1]};
    const unsigned total=n[2]*stride[2];
    auto idx=[&](const I& q){return q[0]+q[1]*stride[1]+q[2]*stride[2];};
    std::vector<uint8_t> flag(total,0);
    // Edges of the 6-connected lattice are blocked by actual triangle crossings.
    // In contrast to a thick voxelised shell this never uses a dilation to
    // force cavities closed. Exterior connectivity is resolution-dependent.
    for(auto face:m.f) {
        P a=m.v[face[0]],b=m.v[face[1]],c=m.v[face[2]];
        for(int d=0;d<3;d++){a[d]=(a[d]-lo[d])/step;b[d]=(b[d]-lo[d])/step;c[d]=(c[d]-lo[d])/step;}
        for(int d=0;d<3;d++){
            const int u=(d+1)%3,v=(d+2)%3;
            const double ux=b[u]-a[u],uy=b[v]-a[v],vx=c[u]-a[u],vy=c[v]-a[v],det=ux*vy-uy*vx;
            if(std::abs(det)<1e-14) continue;
            I q{};
            for(q[u]=int(std::ceil(std::min({a[u],b[u],c[u]})));q[u]<=std::floor(std::max({a[u],b[u],c[u]}));q[u]++)
                for(q[v]=int(std::ceil(std::min({a[v],b[v],c[v]})));q[v]<=std::floor(std::max({a[v],b[v],c[v]}));q[v]++) {
                    const double s=((q[u]-a[u])*vy-(q[v]-a[v])*vx)/det,t=(ux*(q[v]-a[v])-uy*(q[u]-a[u]))/det;
                    if(s < -1e-12||t < -1e-12||s+t > 1+1e-12) continue;
                    q[d]=int(std::floor(a[d]+s*(b[d]-a[d])+t*(c[d]-a[d])));
                    flag.at(idx(q))|=1<<d;
                }
        }
    }
    const int low=argc==7?std::max(0,int(std::ceil((std::stod(argv[5])-lo[2])/step))):0;
    const int high=argc==7?std::min(n[2]-1,int(std::floor((std::stod(argv[6])-lo[2])/step))):n[2]-1;
    if(low>high) throw std::runtime_error("Empty slab");
    const uint32_t seed=low*stride[2];
    for(int z=0;z<n[2];z++)if(z<low||z>high)for(int i=0;i<stride[2];i++)flag[z*stride[2]+i]|=8;
    std::vector<uint32_t> queue{seed}; queue.reserve((high-low+1)*stride[2]);
    flag[seed]|=8;
    for(size_t i=0;i<queue.size();i++){
        const uint32_t p=queue[i]; const I q{int(p%n[0]),int(p/n[0]%n[1]),int(p/stride[2])};
        for(int a=0;a<3;a++){
            const auto visit=[&](uint32_t j){if(!(flag[j]&8)){flag[j]|=8;queue.push_back(j);}};
            if(q[a]+1<n[a]&&!(flag[p]&(1<<a)))visit(p+stride[a]);
            if(q[a]>0&&!(flag[p-stride[a]]&(1<<a)))visit(p-stride[a]);
        }
    }
    std::ofstream out(argv[4],std::ios::binary);
    if(!out.write(reinterpret_cast<const char*>(flag.data()),flag.size()))throw std::runtime_error("Cannot write mask");
    std::cout<<"{\"origin\":["<<lo[0]<<','<<lo[1]<<','<<lo[2]<<"],\"shape\":["<<n[0]<<','<<n[1]<<','<<n[2]<<"],\"step\":"<<step<<",\"interiorLitres\":"<<((high-low+1)*stride[2]-queue.size())*step*step*step/1e6<<"}\n";
}
